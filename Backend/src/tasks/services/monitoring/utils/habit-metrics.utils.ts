import { TaskRecord } from '../../../domain/task.types';
import { NEVER_ABSENT, type AbsentDays } from '../../../../shared/absence/absence.util';
import { calculateNextRecurringDate } from '../../workflow/utils/recurring-calculation.utils';
import { isSeriesTemplate, scheduledDateOf } from '../../workflow/utils/habit-series.utils';
import { toDateKey } from '../../workflow/utils/recurring-dates.utils';
import {
  closedWeeks,
  goalOf,
  isWeeklyGoal,
  mondayOf,
  sundayOf,
  weekTally,
} from '../../workflow/utils/weekly-goal.utils';
import { addDays } from '../../../../gamification/rules/game-days.util';

export interface HabitMetrics {
  currentStreak: number;
  longestStreak: number;
  aderencePercent: number;
  lastCompletedDate: Date | null;
  completedCount: number;
  skippedCount: number;
  missedCount: number;
  /** Só na meta semanal, que conta a sequência em semanas: como vai a semana de hoje. */
  week?: { done: number; goal: number };
}

/** As ocorrências de uma série, da mais antiga para a mais nova. O modelo não é uma ocorrência. */
export function occurrencesOf(series: TaskRecord[]): TaskRecord[] {
  return series
    .filter((task) => !(isSeriesTemplate(task) && !task.isConcluded))
    .sort((a, b) => scheduledDateOf(a).getTime() - scheduledDateOf(b).getTime());
}

/** Quantas datas da regra, entre as duas ocorrências, caíram numa ausência. */
function awayDatesBetween(from: TaskRecord, to: TaskRecord, away: AbsentDays): number {
  if (!to.recurringMissedBefore || !to.recurringRule || !away.spans.length) return 0;
  const end = toDateKey(scheduledDateOf(to));
  let count = 0;
  let date = calculateNextRecurringDate(scheduledDateOf(from), to.recurringRule);
  while (date && toDateKey(date) < end) {
    if (away.has(toDateKey(date))) count += 1;
    date = calculateNextRecurringDate(date, to.recurringRule);
  }
  return count;
}

/** As semanas que fecharam abaixo da meta, sem as que tiveram um dia de ausência. */
function failedWeeks(occurrences: TaskRecord[], todayKey: string, away: AbsentDays): Set<string> {
  const failed = new Set<string>();
  for (const task of occurrences) {
    if (!isWeeklyGoal(task.recurringRule)) continue;
    // na feita, a semana dela é a do dia em que foi feita; na aberta, a do prazo
    const own = mondayOf(
      toDateKey(task.isConcluded ? scheduledDateOf(task) : (task.deadline ?? scheduledDateOf(task))),
    );
    for (let back = 1; back <= (task.recurringMissedBefore ?? 0); back++) {
      failed.add(addDays(own, -7 * back));
    }
    if (!task.isConcluded && !task.shelf) {
      for (const monday of closedWeeks(task, todayKey)) failed.add(monday);
    }
  }
  for (const monday of failed) if (away.count(monday, sundayOf(monday))) failed.delete(monday);
  return failed;
}

/**
 * Meta semanal: a sequência e a aderência contam semanas, não vezes. Uma semana só falha depois de fechar abaixo da
 * meta; a de hoje entra assim que a meta é batida.
 */
function goalMetrics(occurrences: TaskRecord[], todayKey: string, away: AbsentDays): HabitMetrics {
  const goals = new Map<string, number>();
  const current = goalOf(occurrences.at(-1)?.recurringRule);
  for (const task of occurrences) {
    if (!task.isConcluded) continue;
    goals.set(
      mondayOf(toDateKey(scheduledDateOf(task))),
      isWeeklyGoal(task.recurringRule) ? goalOf(task.recurringRule) : current,
    );
  }
  const met = new Set(
    [...goals].filter(([monday, goal]) => weekTally(occurrences, monday).done >= goal).map(([m]) => m),
  );
  const failed = failedWeeks(occurrences, todayKey, away);
  for (const monday of met) failed.delete(monday);

  let run = 0;
  let longestStreak = 0;
  for (const monday of [...met, ...failed].sort()) {
    run = met.has(monday) ? run + 1 : 0;
    longestStreak = Math.max(longestStreak, run);
  }
  const done = occurrences.filter((task) => task.isConcluded && task.recurringState !== 'skipped');
  const judged = met.size + failed.size;
  const last = done.at(-1);
  return {
    currentStreak: run,
    longestStreak,
    aderencePercent: judged ? Math.round((met.size / judged) * 100) : 0,
    lastCompletedDate: last ? scheduledDateOf(last) : null,
    completedCount: done.length,
    skippedCount: occurrences.filter((task) => task.recurringState === 'skipped').length,
    missedCount: failed.size,
    week: { done: weekTally(occurrences, mondayOf(todayKey)).done, goal: current },
  };
}

/**
 * Sequência e aderência de um hábito.
 * - feita: aumenta a sequência; pulada: não aumenta nem quebra, e não entra na aderência;
 * - perdida (vencida e aberta, ou data que passou em branco): quebra a sequência e baixa a aderência;
 * - ainda no prazo, adiada para a frente, pausada ou de um dia de ausência: não conta.
 */
export function habitMetrics(
  series: TaskRecord[],
  todayKey: string,
  away: AbsentDays = NEVER_ABSENT,
): HabitMetrics {
  const occurrences = occurrencesOf(series);
  if (isWeeklyGoal(occurrences.at(-1)?.recurringRule)) {
    return goalMetrics(occurrences, todayKey, away);
  }
  let run = 0;
  let longestStreak = 0;
  let completedCount = 0;
  let skippedCount = 0;
  let missedCount = 0;
  let lastCompletedDate: Date | null = null;

  let previous: TaskRecord | null = null;
  for (const task of occurrences) {
    const missedBefore =
      (task.recurringMissedBefore ?? 0) - (previous ? awayDatesBetween(previous, task, away) : 0);
    previous = task;
    if (missedBefore > 0) {
      missedCount += missedBefore;
      run = 0;
    }
    if (task.recurringState === 'skipped') {
      skippedCount += 1;
    } else if (task.isConcluded || task.recurringState === 'completed') {
      completedCount += 1;
      run += 1;
      longestStreak = Math.max(longestStreak, run);
      lastCompletedDate = task.deadline ?? task.createdAt ?? null;
    } else if (!task.shelf && task.deadline && away.dueOn(toDateKey(task.deadline)) < todayKey) {
      missedCount += 1;
      run = 0;
    }
  }

  const expected = completedCount + missedCount;
  return {
    currentStreak: run,
    longestStreak,
    aderencePercent: expected ? Math.round((completedCount / expected) * 100) : 0,
    lastCompletedDate,
    completedCount,
    skippedCount,
    missedCount,
  };
}

export type HabitDayStatus = 'done' | 'skipped' | 'missed' | 'pending';

export interface HabitDay {
  day: string;
  status: HabitDayStatus;
}

/** Quantos dias o painel da Evolução mostra: quatro semanas. */
export const RECENT_DAYS = 28;

/** No mesmo dia, vale o que mais diz: feita, depois pulada, depois perdida. */
const DAY_WEIGHT: Record<HabitDayStatus, number> = { done: 3, skipped: 2, missed: 1, pending: 0 };

/**
 * O que aconteceu em cada um dos últimos dias, até hoje. Segue a regra de `habitMetrics`, inclusive as datas que
 * passaram em branco. Na meta semanal só aparecem as feitas e as puladas: nenhum dia livre vira falha.
 */
export function recentDays(
  series: TaskRecord[],
  todayKey: string,
  away: AbsentDays = NEVER_ABSENT,
): HabitDay[] {
  const occurrences = occurrencesOf(series);
  const weekly = isWeeklyGoal(occurrences.at(-1)?.recurringRule);
  const from = addDays(todayKey, 1 - RECENT_DAYS);
  const days = new Map<string, HabitDayStatus>();
  const mark = (day: string, status: HabitDayStatus) => {
    const known = days.get(day);
    if (day < from || day > todayKey) return;
    if (!known || DAY_WEIGHT[status] > DAY_WEIGHT[known]) days.set(day, status);
  };

  let previous: TaskRecord | null = null;
  for (const task of occurrences) {
    if (!weekly && previous && task.recurringMissedBefore && task.recurringRule) {
      const end = toDateKey(scheduledDateOf(task));
      let date = calculateNextRecurringDate(scheduledDateOf(previous), task.recurringRule);
      while (date && toDateKey(date) < end) {
        if (!away.has(toDateKey(date))) mark(toDateKey(date), 'missed');
        date = calculateNextRecurringDate(date, task.recurringRule);
      }
    }
    previous = task;
    const day = toDateKey(weekly ? scheduledDateOf(task) : (task.deadline ?? scheduledDateOf(task)));
    if (task.recurringState === 'skipped') mark(day, 'skipped');
    else if (task.isConcluded || task.recurringState === 'completed') mark(day, 'done');
    else if (!weekly && !task.shelf && task.deadline) {
      if (away.dueOn(day) < todayKey) mark(day, 'missed');
      else if (day === todayKey) mark(day, 'pending');
    }
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, status]) => ({ day, status }));
}
