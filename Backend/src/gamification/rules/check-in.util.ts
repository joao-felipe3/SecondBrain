// Check-in manual (item 2): você marca como está o dia, sem captura automática. No máximo um por hora.
import { localDayKey } from './game-days.util';

export const MOODS = ['productive', 'neutral', 'distracted'] as const;
export type Mood = (typeof MOODS)[number];

export const MOOD_LABELS: Record<Mood, string> = {
  productive: 'Produtivo',
  neutral: 'Neutro',
  distracted: 'Distraído',
};

/** Minutos entre dois check-ins. */
export const CHECK_IN_COOLDOWN_MINUTES = 60;

export const isMood = (value: unknown): value is Mood => MOODS.includes(value as Mood);

/** Minutos até poder marcar de novo (0 = pode agora). */
export function minutesUntilNextCheckIn(lastAt: Date | string | null | undefined, now: Date): number {
  if (!lastAt) return 0;
  const last = new Date(lastAt).getTime();
  if (Number.isNaN(last)) return 0;
  const elapsed = (now.getTime() - last) / 60_000;
  if (elapsed < 0) return 0;
  return Math.max(0, Math.ceil(CHECK_IN_COOLDOWN_MINUTES - elapsed));
}

/** Até quando uma resposta dada sem internet ainda é aceita. */
export const LATE_ANSWER_DAYS = 7;

/** A hora de uma resposta que chegou atrasada: relógio adiantado vira agora, e a velha demais devolve `null`. */
export function answeredAt(at: string, now: Date): Date | null {
  const time = new Date(at).getTime();
  if (Number.isNaN(time) || now.getTime() - time > LATE_ANSWER_DAYS * 86_400_000) return null;
  return new Date(Math.min(time, now.getTime()));
}

export interface StoredMood {
  value: Mood;
  at: string;
}

export interface MoodView {
  value: Mood;
  label: string;
  at: string;
  /** Foi marcado hoje (no dia local)? O estado de ontem não vale para a ficha de hoje. */
  today: boolean;
  /** Minutos até poder marcar de novo. */
  nextInMinutes: number;
}

export function moodView(
  stored: Partial<StoredMood> | null | undefined,
  now: Date,
  tzOffsetMinutes: number,
): MoodView | null {
  if (!stored || !isMood(stored.value) || !stored.at) return null;
  const at = new Date(stored.at);
  if (Number.isNaN(at.getTime())) return null;
  return {
    value: stored.value,
    label: MOOD_LABELS[stored.value],
    at: at.toISOString(),
    today: localDayKey(at, tzOffsetMinutes) === localDayKey(now, tzOffsetMinutes),
    nextInMinutes: minutesUntilNextCheckIn(at, now),
  };
}
