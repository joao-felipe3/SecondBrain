import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { JOB_TUNING, JobQueue } from '../jobs/job-queue.service';
import { EventFailure } from './event-failure.schema';
import {
  domainListeners,
  setListenerFailureSink,
  type ListenerFailure,
} from './on-domain-event.decorator';

/** Tentativas, contando a primeira falha, antes de desistir de um evento. */
export const MAX_REPLAY_ATTEMPTS = 5;

export interface ReplaySummary {
  tried: number;
  resolved: number;
  failed: number;
  gaveUp: number;
  /** Falhas de um ouvinte que não existe mais (renomeado ou removido): ficam como estão. */
  unknownListener: number;
}

const RETRY_JOB = 'event.retry';

type Outcome = 'resolved' | 'failed' | 'gaveUp' | 'unknownListener';

const errorInfo = (error: unknown) =>
  error instanceof Error ? { message: error.message, stack: error.stack } : { message: String(error) };

/** O evento como objeto puro, pronto para o Mongo (a classe se perde; os ouvintes só leem campos). */
function payloadOf(event: unknown): Record<string, unknown> {
  if (!event || typeof event !== 'object') return { value: event };
  return { ...(event as Record<string, unknown>) };
}

/**
 * Guarda as falhas dos ouvintes de domínio e as reprocessa (Fase 7, item 1, P-04). Na subida se registra como o
 * destino das falhas de `@OnDomainEvent`.
 */
@Injectable()
export class EventFailuresService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventFailuresService.name);

  constructor(
    @InjectModel(EventFailure.name) private readonly failures: Model<EventFailure>,
    private readonly moduleRef: ModuleRef,
    private readonly queue: JobQueue,
  ) {}

  onModuleInit(): void {
    this.queue.register(RETRY_JOB, (payload) => this.retry(payload));
    setListenerFailureSink((failure) => this.record(failure));
  }

  onModuleDestroy(): void {
    setListenerFailureSink(null);
  }

  async record(failure: ListenerFailure): Promise<void> {
    const payload = payloadOf(failure.event);
    const eventId = typeof payload.eventId === 'string' ? payload.eventId : `sem-id:${Date.now()}`;
    const now = new Date();
    await this.failures.updateOne(
      { eventId, listener: failure.listenerId },
      {
        $setOnInsert: {
          eventName: failure.eventName,
          eventId,
          listener: failure.listenerId,
          userId: typeof payload.userId === 'string' ? payload.userId : undefined,
          payload,
          status: 'pending',
        },
        $set: { lastError: errorInfo(failure.error), lastAttemptAt: now },
        $inc: { attempts: 1 },
      },
      // sem os padrões do schema: o `attempts` padrão brigaria com o `$inc`
      { upsert: true, setDefaultsOnInsert: false },
    );
    if (failure.retry) {
      await this.queue.add(
        RETRY_JOB,
        `${eventId}:${failure.listenerId}`,
        { eventId, listener: failure.listenerId },
        new Date(now.getTime() + JOB_TUNING.retryBaseMs),
      );
    }
  }

  /** A nova tentativa da fila. Lança se falhar: é a fila que decide quando tentar outra vez. */
  private async retry({ eventId, listener }: Record<string, unknown>): Promise<void> {
    const failure = await this.failures
      .findOne({ eventId: String(eventId), listener: String(listener), status: 'pending' })
      .lean();
    // já resolvida pelo `npm run events:replay`
    if (!failure) return;
    const outcome = await this.replayOne(failure, MAX_REPLAY_ATTEMPTS);
    if (outcome !== 'resolved') throw new Error(`${failure.listener} falhou de novo`);
  }

  pending(limit = 100) {
    return this.failures.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(limit).lean();
  }

  /**
   * Chama de novo, um a um, os ouvintes que falharam (só aquele ouvinte, não o evento inteiro: os outros já rodaram).
   * Sucesso marca `resolved`; falha soma uma tentativa e, no limite, marca `gave_up`.
   */
  async replayPending(options: { limit?: number; maxAttempts?: number } = {}): Promise<ReplaySummary> {
    const maxAttempts = options.maxAttempts ?? MAX_REPLAY_ATTEMPTS;
    const summary: ReplaySummary = { tried: 0, resolved: 0, failed: 0, gaveUp: 0, unknownListener: 0 };
    for (const failure of await this.pending(options.limit)) {
      const outcome = await this.replayOne(failure, maxAttempts);
      summary[outcome] += 1;
      if (outcome !== 'unknownListener') summary.tried += 1;
    }
    return summary;
  }

  private async replayOne(
    failure: Pick<EventFailure, 'listener' | 'eventName' | 'payload' | 'attempts'> & { _id: unknown },
    maxAttempts: number,
  ): Promise<Outcome> {
    const entry = domainListeners().find(({ listenerId }) => listenerId === failure.listener);
    if (!entry) return 'unknownListener';
    const now = new Date();
    try {
      const instance: unknown = this.moduleRef.get(entry.listenerClass as never, { strict: false });
      await entry.handler.call(instance, failure.payload);
      await this.failures.updateOne(
        { _id: failure._id },
        { $set: { status: 'resolved', resolvedAt: now, lastAttemptAt: now } },
      );
      return 'resolved';
    } catch (error) {
      const attempts = (failure.attempts ?? 1) + 1;
      const gaveUp = attempts >= maxAttempts;
      await this.failures.updateOne(
        { _id: failure._id },
        {
          $set: {
            attempts,
            lastError: errorInfo(error),
            lastAttemptAt: now,
            ...(gaveUp ? { status: 'gave_up' } : {}),
          },
        },
      );
      this.logger.warn(`Reprocessar ${failure.listener} (${failure.eventName}) falhou de novo`);
      return gaveUp ? 'gaveUp' : 'failed';
    }
  }
}
