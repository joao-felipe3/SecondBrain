import { TaskRecord } from '../../../domain/task.types';
import { isSeriesTemplate, scheduledDateOf } from '../../workflow/utils/habit-series.utils';
import { toDateKey } from '../../workflow/utils/recurring-dates.utils';

export interface HabitMetrics {
  currentStreak: number;
  longestStreak: number;
  aderencePercent: number;
  lastCompletedDate: Date | null;
  completedCount: number;
  skippedCount: number;
  missedCount: number;
}

/** As ocorrências de uma série, da mais antiga para a mais nova. O modelo não é uma ocorrência. */
export function occurrencesOf(series: TaskRecord[]): TaskRecord[] {
  return series
    .filter((task) => !(isSeriesTemplate(task) && !task.isConcluded))
    .sort((a, b) => scheduledDateOf(a).getTime() - scheduledDateOf(b).getTime());
}

/**
 * Sequência e aderência de um hábito.
 * - feita: aumenta a sequência; pulada: não aumenta nem quebra, e não entra na aderência;
 * - perdida (vencida e aberta, ou data que passou em branco): quebra a sequência e baixa a aderência;
 * - ainda no prazo, adiada para a frente ou pausada: não conta.
 */
export function habitMetrics(series: TaskRecord[], todayKey: string): HabitMetrics {
  let run = 0;
  let longestStreak = 0;
  let completedCount = 0;
  let skippedCount = 0;
  let missedCount = 0;
  let lastCompletedDate: Date | null = null;

  for (const task of occurrencesOf(series)) {
    if (task.recurringMissedBefore) {
      missedCount += task.recurringMissedBefore;
      run = 0;
    }
    if (task.recurringState === 'skipped') {
      skippedCount += 1;
    } else if (task.isConcluded || task.recurringState === 'completed') {
      completedCount += 1;
      run += 1;
      longestStreak = Math.max(longestStreak, run);
      lastCompletedDate = task.deadline ?? task.createdAt ?? null;
    } else if (!task.shelf && task.deadline && toDateKey(task.deadline) < todayKey) {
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
