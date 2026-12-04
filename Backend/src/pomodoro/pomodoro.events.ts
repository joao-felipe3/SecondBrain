// Evento do pomodoro (Fase 6). Quem escuta: a gamificação (XP por foco). Na Fase 10, a entrada do FSM de combate.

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

export class PomodoroSessionLoggedEvent {
  constructor(
    public readonly userId: string,
    public readonly session: LoggedSession,
  ) {}
}
