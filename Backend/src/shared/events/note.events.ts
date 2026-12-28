import { DomainEvent } from './domain-event';

/** `note.changed`: uma nota foi criada, alterada, marcada como particular ou apagada. Leva só o id, nunca o texto. */
export class NoteChangedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly noteId: string,
    /** `true` quando foi apagada ou marcada como particular: sai da memória mesmo com ela desligada. */
    readonly removed: boolean = false,
  ) {
    super(userId);
  }
}
