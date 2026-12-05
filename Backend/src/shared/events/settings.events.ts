import { DomainEvent } from './domain-event';

/**
 * `settings.updated`: a gamificação escuta para não cobrar o passado quando o jogo volta da pausa. Leva só os campos
 * que mudaram de valor de verdade, com o valor novo.
 */
export class SettingsUpdatedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly changed: Record<string, unknown>,
  ) {
    super(userId);
  }
}
