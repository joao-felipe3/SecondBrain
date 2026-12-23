// Plano de 4 a 8 semanas (Fase 15B, itens 23 e 28): um projeto em foco, um de apoio e o resto em manutenção. Regras puras.
import { addDays, diffDays } from '../../gamification/rules/game-days.util';
import { inLightWeek, type LightWeekPeriod } from './light-week.util';

export const CYCLE_WEEKS = [4, 6, 8] as const;
export type CycleWeeks = (typeof CYCLE_WEEKS)[number];

/** Números provisórios, à espera do uso real (ver FASE-15B-PENDENCIAS.md). */
export const CYCLE_TUNING = {
  /** Metas por semana, em minutos. */
  minGoal: 30,
  maxGoal: 2400,
  /** De quantos dias sai a meta sugerida. */
  basisDays: 28,
  /** A sugestão é arredondada para meia hora. */
  step: 30,
} as const;

export type PlanRole = 'main' | 'support';

/** Um dia de trabalho já ligado ao projeto. */
export interface WorkRow {
  day: string;
  minutes: number;
  quality: number | null;
  projectId: string | null;
}

export interface CycleNumbers {
  activeDays: number;
  minutes: number;
  tasks: number;
  quality: { average: number; count: number } | null;
}

export const lastDayOf = (from: string, weeks: number): string => addDays(from, weeks * 7 - 1);

/** A semana do plano em que o dia cai, a partir de 0. As semanas contam do dia em que ele começou. */
export function weekIndexOf(from: string, weeks: number, day: string): number | null {
  if (day < from || day > lastDayOf(from, weeks)) return null;
  return Math.floor(diffDays(from, day) / 7);
}

export function weekRange(from: string, index: number): { from: string; to: string } {
  const start = addDays(from, index * 7);
  return { from: start, to: addDays(start, 6) };
}

/** A meta da semana: os dias de uma semana leve aceita pesam menos. */
export function weekGoal(goal: number, from: string, light: LightWeekPeriod | null): number {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const share = days.reduce((sum, day) => sum + (inLightWeek(light, day) ? light!.factor : 1), 0) / 7;
  return share === 1 ? goal : Math.round((goal * share) / 5) * 5;
}

/** Minutos por semana, arredondados para a meia hora. `null`: não há registro deste projeto. */
export function suggestedGoal(minutes: number, recordedDays: number): number | null {
  if (minutes <= 0) return null;
  const { basisDays, minGoal, maxGoal, step } = CYCLE_TUNING;
  // quem começou há poucos dias não é dividido por um mês, mas menos de uma semana também não vira meta maior
  const weeks = Math.min(basisDays, Math.max(7, recordedDays)) / 7;
  return Math.min(maxGoal, Math.max(minGoal, Math.round(minutes / weeks / step) * step));
}

export const minutesIn = (rows: readonly WorkRow[], projectId: string): number =>
  Math.round(rows.reduce((sum, row) => sum + (row.projectId === projectId ? row.minutes : 0), 0));

/** Os quatro números do plano. `rows` e `finished` já vêm só dos projetos dele e do período. */
export function cycleNumbers(rows: readonly WorkRow[], finished: number): CycleNumbers {
  const ratings = rows.flatMap(({ quality }) => quality ?? []);
  const average = ratings.reduce((sum, n) => sum + n, 0) / Math.max(1, ratings.length);
  return {
    activeDays: new Set(rows.map(({ day }) => day)).size,
    minutes: Math.round(rows.reduce((sum, row) => sum + row.minutes, 0)),
    tasks: finished,
    quality: ratings.length ? { average: Math.round(average * 10) / 10, count: ratings.length } : null,
  };
}
