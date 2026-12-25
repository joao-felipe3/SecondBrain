// Revisão semanal (sem tela): quando está na hora e o que revisar. Três passos: as atrasadas (replanejar), as sem prazo
// (datar) e a prévia da próxima semana. Reaproveita as contas do plano do dia, com o "hoje" como argumento.
import { addDays, type DayKey } from '~/composables/utils/dayKeys';
import { atRisk, suggestDay, type RiskItem } from '~/composables/utils/dayPlan';
import { daysUntilDue, isTaskDone, taskDayKey } from '~/composables/utils/taskDates';
import type { MaybeTask, Task, TaskLike } from '~/models/Task';

export const REVIEW_INTERVAL_DAYS = 7;
export const UNDATED_LIMIT = 15;

/** Está na hora de revisar: nunca revisou, ou a última foi há 7 dias ou mais. Data inválida conta como "nunca". */
export function reviewDue(lastReviewIso: string | null | undefined, now: Date): boolean {
  if (!lastReviewIso) return true;
  const last = new Date(lastReviewIso).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= REVIEW_INTERVAL_DAYS * 24 * 60 * 60 * 1000;
}

export interface UndatedItem<T extends TaskLike = Task> {
  task: T;
  suggestedDay: DayKey;
}

export interface ReviewSections<T extends TaskLike = Task> {
  overdue: RiskItem<T>[];
  undated: UndatedItem<T>[];
  /** Quantas sem prazo ficaram de fora da lista (limite de 15). */
  undatedHidden: number;
  nextWeek: Array<{ task: T; day: DayKey }>;
}

const isOpen = (task: MaybeTask) =>
  Boolean(task?._id) &&
  !isTaskDone(task) &&
  !task?.shelf &&
  !(Boolean(task?.recurringRule) && task?.isRecurringInstance === false && !task?.parentRecurringId);

export function reviewSections<T extends TaskLike>(
  tasks: T[],
  today: DayKey,
  capacityMinutes: number,
): ReviewSections<T> {
  const open = (tasks || []).filter(isOpen);

  const overdue = atRisk(open, today, capacityMinutes).filter((risk) => risk.kind === 'overdue');

  const undatedAll = open.filter((task) => taskDayKey(task) === null);
  const undated = undatedAll.slice(0, UNDATED_LIMIT).map((task) => ({
    task,
    suggestedDay: suggestDay(task, open, addDays(today, 1), capacityMinutes),
  }));

  const nextWeek = open
    .filter((task) => {
      const days = daysUntilDue(task, today);
      return days !== null && days >= 1 && days <= 7;
    })
    .map((task) => ({ task, day: taskDayKey(task) as DayKey }))
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) || String(a.task.name).localeCompare(String(b.task.name), 'pt-BR'),
    );

  return { overdue, undated, undatedHidden: Math.max(0, undatedAll.length - UNDATED_LIMIT), nextWeek };
}
