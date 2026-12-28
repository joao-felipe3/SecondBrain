// Plano de 4 a 8 semanas (Fase 15B, itens 22, 23 e 28): um projeto em foco, um de apoio, o resto em manutenção,
// semanas pesadas, médias e leves (deload) e dias de recuperação deliberada. Regras puras.
import { addDays, diffDays } from '../../gamification/rules/game-days.util';
import type { WorkType } from '../../shared/domain/work-type';
import { inLightWeek, type LightWeekPeriod } from './light-week.util';

export const CYCLE_WEEKS = [4, 6, 8] as const;
export type CycleWeeks = (typeof CYCLE_WEEKS)[number];

export const WEEK_INTENSITIES = ['light', 'medium', 'heavy'] as const;
export type WeekIntensity = (typeof WEEK_INTENSITIES)[number];

export type MakerSuggestedMinutes = 60 | 90 | 120;

/** Números provisórios, à espera do uso real (ver PENDENCIAS-QA-FASES-13-A-16.md). */
export const CYCLE_TUNING = {
  /** Metas por semana, em minutos. */
  minGoal: 30,
  maxGoal: 2400,
  /** De quantos dias sai a meta sugerida. */
  basisDays: 28,
  /** A sugestão é arredondada para meia hora. */
  step: 30,
  /** Multiplicadores da meta por intensidade da semana (item 22). */
  goalFactor: { light: 0.7, medium: 1, heavy: 1.2 },
  /** Multiplicadores da capacidade do Plano do dia por intensidade da semana. */
  capacityFactor: { light: 0.7, medium: 1, heavy: 1 },
  /** Capacidade do Plano do dia num dia de recuperação deliberada. */
  recoveryCapacityFactor: 0.5,
  /** Máximo de dias fixos de recuperação deliberada na semana. */
  maxRecoveryWeekdays: 3,
  /** Duração sugerida de Bloco Maker (min) conforme o ritmo. */
  makerMinutes: { light: 60, medium: 90, heavy: 120 },
} as const;

export const WAVE_PRESETS: Record<CycleWeeks, readonly WeekIntensity[]> = {
  4: ['medium', 'medium', 'heavy', 'light'],
  6: ['medium', 'heavy', 'medium', 'heavy', 'medium', 'light'],
  8: ['medium', 'medium', 'heavy', 'light', 'medium', 'heavy', 'heavy', 'light'],
};

export type PlanRole = 'main' | 'support';

/** Um dia de trabalho já ligado ao projeto. */
export interface WorkRow {
  day: string;
  minutes: number;
  quality: number | null;
  projectId: string | null;
  kind?: string;
}

export interface CycleNumbers {
  activeDays: number;
  minutes: number;
  tasks: number;
  quality: { average: number; count: number } | null;
}

/** O desenho de periodização de um plano, pronto para responder por qualquer dia (sem banco). */
export interface CyclePeriodSchedule {
  from: string;
  weeks: CycleWeeks;
  weekKinds: WeekIntensity[];
  recoveryWeekdays: number[];
  recoveryDates: string[];
  skipRecoveryDates: string[];
  workType: WorkType | null;
}

/** O ritmo do plano num dia específico. */
export interface CycleDayPeriod {
  week: number;
  weeks: CycleWeeks;
  intensity: WeekIntensity;
  recoveryDay: boolean;
  /** Multiplicador da capacidade neste dia (0.5 recuperação, 0.7 semana leve, 1 normal). */
  capacityFactor: number;
  /** Duração sugerida de Bloco Maker para o ritmo do dia. */
  makerMinutes: MakerSuggestedMinutes;
  workType: WorkType | null;
  weekFrom: string;
  weekTo: string;
}

export const lastDayOf = (from: string, weeks: number): string => addDays(from, weeks * 7 - 1);

export const uniformWeekKinds = (weeks: CycleWeeks): WeekIntensity[] =>
  Array.from({ length: weeks }, () => 'medium');

export const waveWeekKinds = (weeks: CycleWeeks): WeekIntensity[] => [...WAVE_PRESETS[weeks]];

export function normalizeWeekKinds(
  weeks: CycleWeeks,
  raw?: readonly WeekIntensity[] | null,
): WeekIntensity[] {
  return Array.from({ length: weeks }, (_, i) => {
    const value = raw?.[i];
    return value && (WEEK_INTENSITIES as readonly string[]).includes(value) ? value : 'medium';
  });
}

/** Dia da semana de um `AAAA-MM-DD`: 0 = domingo … 6 = sábado. */
export function weekdayOf(day: string): number {
  return new Date(Date.parse(`${day}T12:00:00.000Z`)).getUTCDay();
}

export function normalizeRecoveryWeekdays(raw?: readonly number[] | null): number[] {
  if (!raw?.length) return [];
  return [...new Set(raw.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    .sort((a, b) => a - b)
    .slice(0, CYCLE_TUNING.maxRecoveryWeekdays);
}

export function isRecoveryDay(
  schedule: Pick<CyclePeriodSchedule, 'recoveryWeekdays' | 'recoveryDates' | 'skipRecoveryDates'>,
  day: string,
): boolean {
  if (schedule.skipRecoveryDates.includes(day)) return false;
  if (schedule.recoveryDates.includes(day)) return true;
  return schedule.recoveryWeekdays.includes(weekdayOf(day));
}

export function cycleDayOn(
  schedule: CyclePeriodSchedule | null | undefined,
  day: string,
): CycleDayPeriod | null {
  if (!schedule) return null;
  const index = weekIndexOf(schedule.from, schedule.weeks, day);
  if (index === null) return null;
  const kinds = normalizeWeekKinds(schedule.weeks, schedule.weekKinds);
  const intensity = kinds[index] ?? 'medium';
  const recoveryDay = isRecoveryDay(schedule, day);
  const weekFactor = CYCLE_TUNING.capacityFactor[intensity];
  const capacityFactor = recoveryDay
    ? Math.min(weekFactor, CYCLE_TUNING.recoveryCapacityFactor)
    : weekFactor;
  const makerMinutes = recoveryDay
    ? CYCLE_TUNING.makerMinutes.light
    : CYCLE_TUNING.makerMinutes[intensity];
  const range = weekRange(schedule.from, index);
  return {
    week: index + 1,
    weeks: schedule.weeks,
    intensity,
    recoveryDay,
    capacityFactor,
    makerMinutes,
    workType: schedule.workType,
    weekFrom: range.from,
    weekTo: range.to,
  };
}

/** Combina o modo do dia (Survival/Berserk) com uma redução de semana leve ou dia de recuperação. */
export const combineCapacityFactor = (dayFactor: number, reductionFactor: number): number =>
  reductionFactor >= 1
    ? dayFactor
    : dayFactor > 1
      ? dayFactor * reductionFactor
      : Math.min(dayFactor, reductionFactor);

/** A semana do plano em que o dia cai, a partir de 0. As semanas contam do dia em que ele começou. */
export function weekIndexOf(from: string, weeks: number, day: string): number | null {
  if (day < from || day > lastDayOf(from, weeks)) return null;
  return Math.floor(diffDays(from, day) / 7);
}

export function weekRange(from: string, index: number): { from: string; to: string } {
  const start = addDays(from, index * 7);
  return { from: start, to: addDays(start, 6) };
}

/**
 * A meta da semana: combina a intensidade planejada (leve, média ou pesada) com a semana leve por fadiga.
 * Quando há semana leve aceita por fadiga, a proteção vence a semana pesada planejada.
 */
export function weekGoal(
  goal: number,
  from: string,
  light: LightWeekPeriod | null,
  intensity: WeekIntensity = 'medium',
): number {
  const base = CYCLE_TUNING.goalFactor[intensity];
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const share =
    days.reduce(
      (sum, day) => sum + (inLightWeek(light, day) ? Math.min(base, light!.factor) : base),
      0,
    ) / 7;
  if (share === 1) return goal;
  const rounded = Math.round((goal * share) / 5) * 5;
  return Math.min(CYCLE_TUNING.maxGoal, Math.max(CYCLE_TUNING.minGoal, rounded));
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
