import { DomainEvent } from './domain-event';

// Evento do pomodoro (Fase 6). Quem escuta: a gamificação (XP por foco). Na Fase 10, a entrada do FSM de combate.

export interface LoggedSession {
  id: string;
  taskId: string | null;
  kind: 'focus' | 'short-break' | 'long-break' | 'sprint' | 'maker';
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  startedAt: Date;
  endedAt: Date;
  interruptionCount?: number;
}

/** `pomodoro.session_logged`: uma sessão de pomodoro foi gravada. */
export class PomodoroSessionLoggedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly session: LoggedSession,
  ) {
    super(userId);
  }
}

/** Tempo sem cronômetro que a pessoa confirmou (Fase 15A). */
export interface TrackedTime {
  /** Id da primeira sessão gravada. */
  id: string;
  taskId: string;
  /** Só o que ainda não estava registrado. */
  seconds: number;
  endedAt: Date;
}

/** `pomodoro.session_tracked`: a pessoa aceitou uma sessão deduzida (ADR-024). */
export class PomodoroSessionTrackedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly tracked: TrackedTime,
  ) {
    super(userId);
  }
}

/** `pomodoro.session_untracked`: a pessoa desfez um registro que uma regra automática tinha feito. */
export class PomodoroSessionUntrackedEvent extends DomainEvent {
  constructor(
    userId: string,
    /** O mesmo id que foi no `session_tracked`. */
    readonly trackedId: string,
  ) {
    super(userId);
  }
}
