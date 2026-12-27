import { DomainEvent } from './domain-event';

/** `intervention.opened`: um aviso da Vigília se abriu, novo ou de volta depois de adiado. Leva só o id, sem o texto. */
export class InterventionOpenedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly interventionId: string,
    readonly triggerType: string,
    /** A hora que a pessoa escolheu para ele. Nulo: algo que acabou de acontecer. */
    readonly chosenAt: Date | null = null,
  ) {
    super(userId);
  }
}
