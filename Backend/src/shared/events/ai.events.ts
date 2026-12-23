import { DomainEvent } from './domain-event';

/** `ai.budget_reached`: uma chamada paga foi recusada pelo teto do dia. Sai no máximo uma vez por dia. */
export class AiBudgetReachedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly limitUsd: number,
  ) {
    super(userId);
  }
}
