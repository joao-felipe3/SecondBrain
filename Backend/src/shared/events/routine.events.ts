import { DomainEvent } from './domain-event';

/** `anchor.completed`: o usuário tocou numa âncora da rotina (refeição, "Chegar em casa"...). Só auditoria até a Fase 10. */
export class AnchorCompletedEvent extends DomainEvent {
  constructor(
    userId: string,
    /** Id do bloco da rotina, ou `manual:...` numa âncora avulsa. */
    readonly blockId: string,
    readonly day: string,
    readonly name: string,
    readonly completedAt: Date,
    readonly kind: string = 'other',
  ) {
    super(userId);
  }
}

/** `anchor.skipped`: o usuário disse que pulou a refeição. */
export class AnchorSkippedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly blockId: string,
    readonly day: string,
    readonly kind: string,
  ) {
    super(userId);
  }
}

/** `anchor.undone`: a resposta à âncora (aconteceu ou pulei) foi desfeita. */
export class AnchorUndoneEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly blockId: string,
    readonly day: string,
    readonly kind: string,
  ) {
    super(userId);
  }
}

/** `day.closed`: o ritual "Encerrar o dia" foi concluído. Só auditoria; não gera ganho nem punição. */
export class DayClosedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly day: string,
    readonly closedAt: Date,
    /** Tarefas preparadas para o dia seguinte. */
    readonly preparedCount: number,
    /** Pendências que foram para a estante (guardadas, quebradas em passos ou arquivadas). */
    readonly shelvedCount: number,
    /** Fechado na manhã seguinte, na versão rápida. */
    readonly late: boolean,
  ) {
    super(userId);
  }
}
