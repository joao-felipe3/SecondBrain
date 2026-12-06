import { randomUUID } from 'node:crypto';
import { userIdOr } from '../user/default-user';

/** Versão do formato dos eventos. Muda quando um campo sai ou muda de sentido; campo novo opcional não muda. */
export const DOMAIN_EVENT_VERSION = 1;

/** O que todo evento traz, além da carga útil (Fase 7, item 1). */
export interface EventEnvelope {
  readonly eventId: string;
  readonly occurredAt: Date;
  /** Dono do evento; `default-user` até o login. */
  readonly userId: string;
  readonly version: number;
}

/**
 * Base de todos os eventos de domínio. A subclasse passa o `userId` (ou nada, e vale o usuário padrão) para o
 * `super` e não redeclara os campos do envelope: com `useDefineForClassFields` (alvo ES2023), redeclarar um campo
 * sem valor apaga o que a base gravou.
 */
export abstract class DomainEvent implements EventEnvelope {
  readonly eventId: string = randomUUID();
  readonly occurredAt: Date = new Date();
  readonly version: number = DOMAIN_EVENT_VERSION;
  readonly userId: string;

  protected constructor(userId?: string | null) {
    this.userId = userIdOr(userId);
  }
}
