import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../../config/env';
import { BackgroundJob } from './background-job.schema';

export const JOB_TUNING = {
  checkEveryMs: 30_000,
  /** Um trabalho que passa disto sem terminar é dado como perdido e volta para a fila. */
  leaseMs: 5 * 60_000,
  /** A espera depois da 1ª falha; cada nova falha espera 4 vezes mais. */
  retryBaseMs: 60_000,
  retryMaxMs: 6 * 3_600_000,
  maxAttempts: 4,
  keepDoneDays: 30,
} as const;

/** Recebe o que foi guardado. Pode rodar mais de uma vez: precisa dar o mesmo resultado se repetir. */
export type JobHandler = (payload: Record<string, unknown>, key: string) => Promise<void>;

/** Ainda não é hora: o trabalho volta em `until`, sem contar como falha. */
export class JobPostponed extends Error {
  constructor(
    readonly until: Date,
    reason = 'adiado',
  ) {
    super(reason);
  }
}

export const retryDelay = (attempts: number): number =>
  Math.min(JOB_TUNING.retryMaxMs, JOB_TUNING.retryBaseMs * 4 ** Math.max(0, attempts - 1));

const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;
const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 500);

/**
 * Fila de trabalhos em segundo plano no próprio MongoDB (Fase 16, itens 3 e 6, ADR-033). Uma falha tenta de novo mais
 * tarde; depois de `maxAttempts`, o trabalho fica como `dead`. Um reinício no meio não perde nem duplica o trabalho.
 */
@Injectable()
export class JobQueue implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(JobQueue.name);
  private readonly handlers = new Map<string, JobHandler>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<number> | null = null;
  private stopped = false;

  constructor(@InjectModel(BackgroundJob.name) private readonly jobs: Model<BackgroundJob>) {}

  onApplicationBootstrap(): void {
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => this.tick(), JOB_TUNING.checkEveryMs);
    this.tick();
  }

  /** Espera o trabalho atual terminar; o resto fica guardado para a próxima subida. */
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running?.catch(() => undefined);
  }

  /** Quem faz cada tipo de trabalho. Chame no `onModuleInit` do serviço dono. */
  register(kind: string, handler: JobHandler): void {
    this.handlers.set(kind, handler);
  }

  /** Guarda um trabalho. Repetir o mesmo `key` não faz nada, a não ser que ele já tenha desistido: aí recomeça. */
  async add(
    kind: string,
    key: string,
    payload: Record<string, unknown> = {},
    runAt: Date = new Date(),
  ): Promise<void> {
    const fresh = { payload, status: 'queued' as const, attempts: 0, runAt, lastError: null };
    try {
      await this.jobs.updateOne(
        { kind, key },
        { $setOnInsert: { ...fresh, lockedUntil: null } },
        { upsert: true, setDefaultsOnInsert: false },
      );
    } catch (error) {
      // dois pedidos ao mesmo tempo: o outro já guardou
      if (!isDuplicate(error)) throw error;
    }
    await this.jobs.updateOne({ kind, key, status: 'dead' }, { $set: fresh });
  }

  /** Faz tudo o que já venceu, um por vez. Devolve quantos rodaram. */
  async runDue(now: () => Date = () => new Date()): Promise<number> {
    let done = 0;
    while (!this.stopped) {
      const job = await this.claim(now());
      if (!job) break;
      await this.run(job, now);
      done += 1;
    }
    return done;
  }

  /** Confere a fila já, sem esperar a próxima volta. */
  wake(): void {
    if (this.timer) this.tick();
  }

  private tick(): void {
    if (this.running) return;
    this.running = this.runDue()
      .catch((error: unknown) => {
        this.logger.warn(`Fila em segundo plano: ${messageOf(error)}`);
        return 0;
      })
      .finally(() => {
        this.running = null;
      });
  }

  private claim(now: Date) {
    return this.jobs
      .findOneAndUpdate(
        {
          // um tipo sem dono neste processo espera quem saiba fazê-lo
          kind: { $in: [...this.handlers.keys()] },
          $or: [
            { status: 'queued', runAt: { $lte: now } },
            { status: 'running', lockedUntil: { $lte: now } },
          ],
        },
        {
          $set: { status: 'running', lockedUntil: new Date(now.getTime() + JOB_TUNING.leaseMs) },
          $inc: { attempts: 1 },
        },
        { sort: { runAt: 1 }, returnDocument: 'after' },
      )
      .lean();
  }

  private async run(
    job: Pick<BackgroundJob, 'kind' | 'key' | 'payload' | 'attempts'>,
    now: () => Date,
  ): Promise<void> {
    const { kind, key, attempts } = job;
    // se o trabalho já passou para outra tentativa, esta não muda mais nada
    const mine = { kind, key, attempts, status: 'running' as const };
    try {
      // só passa do limite quem derrubou o processo em todas as tentativas
      if (attempts > JOB_TUNING.maxAttempts) throw new Error('O trabalho nunca chegou ao fim.');
      await this.handlers.get(kind)!(job.payload ?? {}, key);
      const expireAt = new Date(now().getTime() + JOB_TUNING.keepDoneDays * 86_400_000);
      await this.jobs.updateOne(mine, {
        $set: { status: 'done', lockedUntil: null, lastError: null, expireAt },
      });
    } catch (error) {
      if (error instanceof JobPostponed) {
        await this.jobs.updateOne(mine, {
          $set: { status: 'queued', lockedUntil: null, runAt: error.until },
          $inc: { attempts: -1 },
        });
        return;
      }
      const lastError = messageOf(error);
      const dead = attempts >= JOB_TUNING.maxAttempts;
      await this.jobs.updateOne(mine, {
        $set: {
          status: dead ? 'dead' : 'queued',
          lockedUntil: null,
          lastError,
          ...(dead ? {} : { runAt: new Date(now().getTime() + retryDelay(attempts)) }),
        },
      });
      const outcome = dead ? 'desistiu' : 'vai tentar de novo';
      this.logger[dead ? 'error' : 'warn'](`${kind} (${key}) ${outcome}: ${lastError}`);
    }
  }
}
