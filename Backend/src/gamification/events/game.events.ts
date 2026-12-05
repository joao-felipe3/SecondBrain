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

/**
 * O ciclo de um projeto foi encerrado (item 13, P-05). O módulo de projetos ouve e arquiva o projeto, o que tira as
 * tarefas abertas dele do mural; a gamificação não mexe em projetos.
 */
export class CycleClosedEvent {
  constructor(
    public readonly userId: string,
    public readonly projectId: string,
    public readonly cycleId: string,
  ) {}
}

/** O ciclo foi reaberto: o projeto volta à situação de antes do encerramento (se ainda estiver arquivado por ele). */
export class CycleReopenedEvent {
  constructor(
    public readonly userId: string,
    public readonly projectId: string,
    public readonly cycleId: string,
  ) {}
}
