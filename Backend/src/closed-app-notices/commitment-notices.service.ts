import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import { addDays, localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { PushService, retryLater, type PushPayload } from '../notifications-push/push.service';
import { daysOf, happensOn } from '../routine/commitments/commitment-repeat.util';
import { Commitment } from '../routine/commitments/commitment.schema';
import { clockOf } from '../routine/routine.util';
import { JobQueue } from '../shared/jobs/job-queue.service';
import { COMMITMENT_JOB } from './notice-jobs';

const CHECK_EVERY_MS = 30_000;
const MINUTE_MS = 60_000;
/** Depois de começar, por quanto tempo ainda vale avisar. */
const LATE_MS = 10 * MINUTE_MS;

type Row = Pick<
  Commitment,
  | 'userId'
  | 'name'
  | 'date'
  | 'startMinute'
  | 'durationMinutes'
  | 'place'
  | 'noticeMinutes'
  | 'repeat'
  | 'exceptions'
  | 'updatedAt'
> & { _id: unknown };

/** "agora", "em 45 min", "em 2 h", "hoje às 14:00", "amanhã às 14:00", "em 3 dias". */
export function startsText(startsAt: Date, now: Date, tz: number): string {
  const minutes = Math.round((startsAt.getTime() - now.getTime()) / MINUTE_MS);
  if (minutes <= 0) return 'agora';
  if (minutes < 60) return `em ${minutes} min`;
  const days = Math.round(
    (Date.parse(localDayKey(startsAt, tz)) - Date.parse(localDayKey(now, tz))) / 86_400_000,
  );
  if (days > 1) return `em ${days} dias`;
  if (minutes % 60 === 0 && minutes <= 180) return `em ${minutes / 60} h`;
  const local = new Date(startsAt.getTime() - tz * MINUTE_MS);
  const clock = clockOf(local.getUTCHours() * 60 + local.getUTCMinutes());
  return `${days === 1 ? 'amanhã' : 'hoje'} às ${clock}`;
}

/**
 * Avisa os compromissos com a antecedência escolhida (Fase 17B, item 3). Cada aviso vai para a fila com o dia e a hora em
 * que o compromisso começa: reiniciar o servidor não o perde nem repete. O registro é relido na entrega, então mudar,
 * apagar ou tirar o aviso já o cancela, e uma hora nova dá um aviso novo.
 */
@Injectable()
export class CommitmentNoticesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CommitmentNoticesService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectModel(Commitment.name) private readonly model: Model<Commitment>,
    private readonly ledger: GameLedgerService,
    private readonly push: PushService,
    private readonly queue: JobQueue,
  ) {}

  onModuleInit(): void {
    this.queue.register(COMMITMENT_JOB, ({ id, day, startsAt }) =>
      this.deliver(String(id), String(day), new Date(String(startsAt))),
    );
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        this.logger.warn(`Compromissos: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, CHECK_EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Põe na fila os avisos cuja hora chegou. Devolve quantos. */
  async sweep(now: Date = new Date()): Promise<number> {
    const offsets = new Map<string, number>();
    let due = 0;
    for (const row of await this.candidates(now)) {
      if (!offsets.has(row.userId)) offsets.set(row.userId, await this.offsetOf(row.userId));
      for (const { day, startsAt } of this.dueOf(row, now, offsets.get(row.userId)!)) {
        await this.queue.add(
          COMMITMENT_JOB,
          `${String(row._id)}:${startsAt.getTime()}:${row.noticeMinutes}`,
          { id: String(row._id), day, startsAt: startsAt.toISOString() },
          now,
        );
        due += 1;
      }
    }
    if (due) this.queue.wake();
    return due;
  }

  async deliver(id: string, day: string, startsAt: Date, now: Date = new Date()): Promise<void> {
    const row = await this.model.findById(id).lean<Row | null>().exec();
    if (!row || row.noticeMinutes === null || row.noticeMinutes === undefined) return;
    const tz = await this.offsetOf(row.userId);
    // mudou de dia ou de hora depois de entrar na fila: o aviso certo é outro
    if (!happensOn(row, day) || this.startOf(row, day, tz).getTime() !== startsAt.getTime()) return;
    if (now.getTime() < startsAt.getTime() - row.noticeMinutes * MINUTE_MS) return;
    if (now.getTime() > startsAt.getTime() + LATE_MS) return;

    const result = await this.push.sendPush(
      row.userId,
      this.payloadOf(row, day, startsAt, now, tz),
      now,
      {
        // a pessoa escolheu a hora: vale também no silêncio e na ausência
        chosenTime: true,
        ttlSeconds: Math.ceil((startsAt.getTime() + LATE_MS - now.getTime()) / 1000),
      },
    );
    retryLater(result);
  }

  /** Os que têm aviso e podem começar de ontem até o maior prazo de aviso. */
  private candidates(now: Date): Promise<Row[]> {
    const day = now.toISOString().slice(0, 10);
    return this.model
      .find({
        noticeMinutes: { $ne: null },
        $or: [
          { repeat: null, date: { $gte: addDays(day, -2) } },
          { repeat: { $ne: null }, 'repeat.until': null },
          { repeat: { $ne: null }, 'repeat.until': { $gte: addDays(day, -2) } },
        ],
      })
      .lean<Row[]>()
      .exec();
  }

  private dueOf(row: Row, now: Date, tz: number): Array<{ day: string; startsAt: Date }> {
    const notice = row.noticeMinutes! * MINUTE_MS;
    const from = localDayKey(new Date(now.getTime() - LATE_MS), tz);
    const to = localDayKey(new Date(now.getTime() + notice), tz);
    return daysOf(row, from, to)
      .map((day) => ({ day, startsAt: this.startOf(row, day, tz) }))
      .filter(({ startsAt }) => {
        const at = startsAt.getTime() - notice;
        if (at > now.getTime() || now.getTime() > startsAt.getTime() + LATE_MS) return false;
        // a hora do aviso já tinha passado quando a pessoa o marcou: ela acabou de ver, não precisa de aviso
        return !row.updatedAt || at >= row.updatedAt.getTime();
      });
  }

  private startOf({ startMinute }: Pick<Row, 'startMinute'>, day: string, tz: number): Date {
    return new Date(Date.parse(`${day}T00:00:00.000Z`) + (startMinute + tz) * MINUTE_MS);
  }

  /** O fuso do aparelho da pessoa, que o app guarda ao abrir. */
  private async offsetOf(userId: string): Promise<number> {
    return normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
  }

  private payloadOf(row: Row, day: string, startsAt: Date, now: Date, tz: number): PushPayload {
    const start = clockOf(row.startMinute);
    const hours = `${start} às ${clockOf(row.startMinute + row.durationMinutes)}`;
    return {
      title: `${row.name} ${startsText(startsAt, now, tz)}`,
      body: row.place ? `${hours} · ${row.place}` : hours,
      tag: `commitment-${String(row._id)}`,
      renotify: true,
      data: { url: `/calendar?dia=${day}` },
      discreet: { title: 'Compromisso', body: `Você tem um compromisso às ${start}.` },
    };
  }
}
