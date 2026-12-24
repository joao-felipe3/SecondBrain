import { DomainEvent } from './domain-event';

/** `braindump.changed`: um pensamento da Descarga foi anotado, convertido ou apagado. Leva só o id, nunca o texto. */
export class BrainDumpChangedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly itemId: string,
    readonly deleted: boolean = false,
  ) {
    super(userId);
  }
}
