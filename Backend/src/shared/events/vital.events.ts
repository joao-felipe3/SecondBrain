import { DomainEvent } from './domain-event';

/**
 * `vital.changed`: Energia ou Sanidade mudou, e o valor novo já está gravado (Fase 14). O HP não passa por aqui: ele
 * muda no livro-razão, que publica `game.reward_granted`.
 */
export class VitalChangedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly vital: 'energy' | 'sanity',
    readonly delta: number,
    readonly value: number,
    readonly cause: string,
  ) {
    super(userId);
  }
}
