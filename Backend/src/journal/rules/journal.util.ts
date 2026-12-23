import { TRACKED_KIND } from '../../pomodoro/pomodoro-session.schema';

export const JOURNAL_TUNING = {
  /** Quantos dias cada página do diário mostra. */
  pageDays: 7,
  /** Intervalo menor que isto entre duas sessões não é uma pausa. */
  minPauseMinutes: 5,
} as const;

/** O que entra no diário: trabalho, com ou sem cronômetro. Pausa não é treino. */
export const JOURNAL_KINDS = ['focus', 'sprint', 'maker', TRACKED_KIND] as const;

/** Foi o relógio que mediu, ou a pessoa confirmou depois? */
export const isTimed = (kind: string): boolean => kind !== TRACKED_KIND;

/** Os instantes em que um dia local começa e o seguinte começa. `tz` como em `getTimezoneOffset`. */
export function dayBounds(from: string, to: string, tz: number): { start: Date; end: Date } {
  const midnight = (day: string) => Date.parse(`${day}T00:00:00.000Z`) + tz * 60_000;
  return { start: new Date(midnight(from)), end: new Date(midnight(to) + 86_400_000) };
}

/** Os intervalos entre sessões do mesmo dia. `sessions` vem da mais antiga para a mais nova. */
export function pausesOf(sessions: ReadonlyArray<{ day: string; startedAt: Date; endedAt: Date }>): {
  count: number;
  minutes: number;
} {
  let count = 0;
  let minutes = 0;
  for (let i = 1; i < sessions.length; i += 1) {
    const [last, next] = [sessions[i - 1], sessions[i]];
    const gap = Math.round((next.startedAt.getTime() - last.endedAt.getTime()) / 60_000);
    if (last.day !== next.day || gap < JOURNAL_TUNING.minPauseMinutes) continue;
    count += 1;
    minutes += gap;
  }
  return { count, minutes };
}
