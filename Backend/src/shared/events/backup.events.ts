import { DomainEvent } from './domain-event';

/** `backup.failed`: o backup do dia falhou várias vezes seguidas. Sai no máximo uma vez por dia. */
export class BackupFailedEvent extends DomainEvent {
  constructor(userId: string) {
    super(userId);
  }
}
