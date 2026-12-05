// Evento do pomodoro (Fase 6). Quem escuta: a gamificação (XP por foco). Na Fase 10, a entrada do FSM de combate.

export const POMODORO_SESSION_LOGGED = 'pomodoro.session_logged';

export interface LoggedSession {
  id: string;
  taskId: string | null;
  kind: 'focus' | 'short-break' | 'long-break' | 'sprint';
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  startedAt: Date;
  endedAt: Date;
}

/** Uma sessão de pomodoro foi gravada. */
export class PomodoroSessionLoggedEvent {
  constructor(
    public readonly userId: string,
    public readonly session: LoggedSession,
  ) {}
}
