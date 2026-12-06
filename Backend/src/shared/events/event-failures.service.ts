import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { EventFailure } from './event-failure.schema';
import {
  domainListeners,
  setListenerFailureSink,
  type DomainListenerEntry,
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
  ) {}

  onModuleInit(): void {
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
    const byId = new Map<string, DomainListenerEntry>(
      domainListeners().map((entry) => [entry.listenerId, entry]),
    );

    for (const failure of await this.pending(options.limit)) {
      const entry = byId.get(failure.listener);
      if (!entry) {
        summary.unknownListener += 1;
        continue;
      }
      summary.tried += 1;
      const now = new Date();
      try {
        const instance: unknown = this.moduleRef.get(entry.listenerClass as never, { strict: false });
        await entry.handler.call(instance, failure.payload);
        await this.failures.updateOne(
          { _id: failure._id },
          { $set: { status: 'resolved', resolvedAt: now, lastAttemptAt: now } },
        );
        summary.resolved += 1;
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
        if (gaveUp) summary.gaveUp += 1;
        else summary.failed += 1;
        this.logger.warn(`Reprocessar ${failure.listener} (${failure.eventName}) falhou de novo`);
      }
    }
    return summary;
  }
}
