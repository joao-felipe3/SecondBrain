import { DomainEvent } from './domain-event';

/** `project.deleted`: o projeto foi apagado. Quem escuta: a Academia, que solta a trilha ligada a ele. */
export class ProjectDeletedEvent extends DomainEvent {
  constructor(
    userId: string | undefined,
    readonly projectId: string,
  ) {
    super(userId);
  }
}
