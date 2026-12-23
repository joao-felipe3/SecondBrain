import { DomainEvent } from './domain-event';

// Eventos que a gamificação emite (Fase 6). A Fase 10 os repassa pelo WebSocket do combate.

/** `game.reward_granted`: um lançamento entrou no razão (ganho ou perda). O combate ouve (Recuo ao Acampamento). */
export class GameRewardGrantedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly kind: string,
    readonly deltas: { xp: number; coins: number; hp: number },
    readonly explanation: string[],
    readonly idempotencyKey: string,
  ) {
    super(userId);
  }
}

/** `game.level_up`: o personagem subiu de nível. Só auditoria até a Fase 10. */
export class GameLevelUpEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly fromLevel: number,
    readonly toLevel: number,
  ) {
    super(userId);
  }
}

/** `character.checked_in`: o usuário marcou como está o dia (produtivo, neutro ou distração). Só auditoria. */
export class CharacterCheckedInEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly mood: string,
    readonly at: Date,
  ) {
    super(userId);
  }
}

/** `character.energy_reported`: a pessoa disse como está a energia (0 a 100), na ficha ou no check-in da manhã. */
export class CharacterEnergyReportedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly level: number,
  ) {
    super(userId);
  }
}

/**
 * `cycle.closed`: o ciclo de um projeto foi encerrado (item 13, P-05). O módulo de projetos ouve e arquiva o projeto,
 * o que tira as tarefas abertas dele do mural; a gamificação não mexe em projetos.
 */
export class CycleClosedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly projectId: string,
    readonly cycleId: string,
  ) {
    super(userId);
  }
}

/** `cycle.reopened`: o projeto volta à situação de antes do encerramento (se ainda estiver arquivado por ele). */
export class CycleReopenedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly projectId: string,
    readonly cycleId: string,
  ) {
    super(userId);
  }
}
