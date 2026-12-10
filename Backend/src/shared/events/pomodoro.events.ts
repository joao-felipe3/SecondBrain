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
