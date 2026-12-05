import type { SessionKind } from './pomodoro-session.schema';

/** Uma sessão de pomodoro foi gravada (o jogador ganha XP com foco e sprint concluídos). */
export class PomodoroSessionLoggedEvent {
  constructor(
    public readonly userId: string,
    public readonly kind: SessionKind,
    public readonly completed: boolean,
    public readonly startedAt: Date,
    public readonly taskId: string | null,
  ) {}
}

export const POMODORO_SESSION_LOGGED = 'pomodoro.session_logged';
