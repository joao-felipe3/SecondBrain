// Evento das configurações (Fase 6): a gamificação escuta para não cobrar o passado quando o jogo volta da pausa.

/** Só os campos que mudaram de valor de verdade, com o valor novo. */
export class SettingsUpdatedEvent {
  constructor(
    public readonly userId: string,
    public readonly changed: Record<string, unknown>,
  ) {}
}
