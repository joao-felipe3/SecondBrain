import { addDays, diffDays } from '../../gamification/rules/game-days.util';

// Tela Evolução (Fase 17, item 3): regras puras. A semana vai de segunda a domingo e só entra depois de terminar.

/** Os períodos que a tela oferece, em semanas. */
export const EVOLUTION_PERIODS = [4, 12, 52] as const;
export type EvolutionPeriod = (typeof EVOLUTION_PERIODS)[number];

/** O "seu normal": a semana do meio entre as mais recentes, e só com um mês de registros. */
export const USUAL_TUNING = { minWeeks: 4, window: 26 } as const;

/** A segunda-feira da semana de um dia. */
export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T12:00:00.000Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** A primeira semana inteira de quem começou a registrar neste dia: uma semana cortada pareceria fraca. */
export function firstFullWeek(firstDay: string): string {
  const monday = mondayOf(firstDay);
  return monday === firstDay ? monday : addDays(monday, 7);
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (!sorted.length) return 0;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** `totals`: minutos de cada semana inteira, da mais antiga para a mais nova. */
export function usualMinutes(totals: readonly number[]): number | null {
  if (totals.length < USUAL_TUNING.minWeeks) return null;
  return Math.round(median(totals.slice(-USUAL_TUNING.window)));
}

/** Parte do todo, de 0 a 100. `null`: não há todo com que comparar. */
export function percentOf(part: number, whole: number): number | null {
  if (!(whole > 0)) return null;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

/** Quantas semanas inteiras há entre o primeiro registro e a segunda-feira desta semana. */
export function fullWeeksSince(firstDay: string | null, thisMonday: string): number {
  return firstDay ? Math.max(0, diffDays(firstFullWeek(firstDay), thisMonday) / 7) : 0;
}

/** A fila de reenvio pode ter gravado a mesma sessão duas vezes. */
export function uniqueByStart<T extends { startedAt: Date }>(rows: readonly T[]): T[] {
  return [...new Map(rows.map((row) => [row.startedAt.getTime(), row])).values()];
}
