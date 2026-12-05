// Eventos que a gamificação emite (Fase 6). A Fase 10 os repassa pelo WebSocket do combate.

/** Um lançamento entrou no razão (ganho ou perda). */
export class GameRewardGrantedEvent {
  constructor(
    public readonly userId: string,
    public readonly kind: string,
    public readonly deltas: { xp: number; coins: number; hp: number },
    public readonly explanation: string[],
    public readonly idempotencyKey: string,
  ) {}
}

/** O personagem subiu de nível. */
export class GameLevelUpEvent {
  constructor(
    public readonly userId: string,
    public readonly fromLevel: number,
    public readonly toLevel: number,
  ) {}
}

/** O usuário marcou como está o dia (produtivo, neutro ou distração). */
export class CharacterCheckedInEvent {
  constructor(
    public readonly userId: string,
    public readonly mood: string,
    public readonly at: Date,
  ) {}
}
