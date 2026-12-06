import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { envFlag, envString, isTestEnv } from '../../config/env';
import type { DomainEventName } from './catalog';

/** Canal do Redis onde os eventos saem, um JSON por mensagem: `{ name, event }`. */
export const DOMAIN_EVENTS_CHANNEL = 'domain-events';

/**
 * Repasse dos eventos ao Redis PubSub (P-01: Redis continua opcional). Desligado por padrão; liga com
 * `EVENTS_REDIS_PUBSUB=1` e `REDIS_URL`. Só publica: quem ouve dentro do processo continua sendo o `EventEmitter2`,
 * e nada volta do Redis para cá (voltaria em dobro). Serve a consumidores de fora, como o WebSocket da Fase 10.
 * Uma falha do Redis nunca chega a quem publicou.
 */
@Injectable()
export class RedisEventRelay implements OnModuleDestroy {
  private readonly logger = new Logger(RedisEventRelay.name);
  private client: Redis | null = null;

  constructor() {
    const url = envString('REDIS_URL');
    if (!envFlag('EVENTS_REDIS_PUBSUB') || !url || isTestEnv()) return;
    this.client = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1 });
    this.client.on('error', (error) => this.logger.warn(`Redis dos eventos: ${error.message}`));
    this.logger.log(`Eventos de domínio repassados ao Redis (canal ${DOMAIN_EVENTS_CHANNEL})`);
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  forward(name: DomainEventName, event: unknown): void {
    if (!this.client) return;
    let message: string;
    try {
      message = JSON.stringify({ name, event });
    } catch (error) {
      this.logger.warn(`Evento ${name} não virou JSON: ${(error as Error).message}`);
      return;
    }
    this.client.publish(DOMAIN_EVENTS_CHANNEL, message).catch((error: Error) => {
      this.logger.warn(`Falha ao repassar ${name} ao Redis: ${error.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit().catch(() => undefined);
  }
}
