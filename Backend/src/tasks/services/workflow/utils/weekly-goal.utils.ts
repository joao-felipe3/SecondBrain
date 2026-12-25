import type { RecurringRuleDto } from '../../../dto/task/create-task.dto';
import type { TaskPatch, TaskRecord, TaskRecurrenceRule } from '../../../domain/task.types';
import { addDays, diffDays } from '../../../../gamification/rules/game-days.util';
import { toDateKey } from './recurring-dates.utils';

/**
 * Hábito "3 vezes por semana, em qualquer dia" (Fase 17B, item 10). Há sempre uma ocorrência aberta, que vale até o
 * domingo: por isso um dia livre nunca vence. Só a semana que fecha abaixo da meta conta como falha.
 *
 * - `recurringDate`: aberta, o dia a partir do qual ela existe; feita ou pulada, o dia em que isso aconteceu;
 * - `recurringMissedBefore`: quantas semanas fecharam abaixo da meta antes desta;
 * - `goalLeft`: quantas vezes faltam na semana, contando esta.
 */
export const WEEKLY_GOAL = 'weekly-goal';

type Rule = RecurringRuleDto | TaskRecurrenceRule;

export const isWeeklyGoal = (rule?: { frequency?: string } | null): boolean =>
  rule?.frequency === WEEKLY_GOAL;

export const goalOf = (rule?: { timesPerWeek?: number } | null): number => rule?.timesPerWeek ?? 1;

/** Segunda a domingo, como nas séries semanais. */
export const mondayOf = (key: string): string =>
  addDays(key, -((new Date(`${key}T12:00:00.000Z`).getUTCDay() + 6) % 7));
export const sundayOf = (key: string): string => addDays(mondayOf(key), 6);

/** O dia pedido, na mesma hora de `time`. */
export const atTimeOf = (key: string, time: Date): Date =>
  new Date(`${key}T${time.toISOString().slice(11)}`);

/** Até quando vale a ocorrência que começa em `from`: o domingo, ou a data final da série. */
export function goalDeadline(from: Date, rule: Rule): Date {
  const sunday = sundayOf(toDateKey(from));
  const end = rule.endDate ? toDateKey(new Date(rule.endDate)) : sunday;
  return atTimeOf(end < sunday && end >= toDateKey(from) ? end : sunday, from);
}

/** O que a primeira ocorrência de uma semana leva, seja no começo da série ou ao retomá-la. */
export const goalStart = (from: Date, rule: Rule): TaskPatch => ({
  recurringDate: from,
  deadline: goalDeadline(from, rule),
  goalLeft: goalOf(rule),
});

const dayOf = (task: TaskRecord): string =>
  toDateKey(new Date(task.recurringDate ?? task.deadline ?? task.createdAt ?? new Date()));

/** Feitas e puladas na semana que começa em `monday`. */
export function weekTally(series: TaskRecord[], monday: string): { done: number; skipped: number } {
  const tally = { done: 0, skipped: 0 };
  for (const task of series) {
    if (!task.isConcluded || mondayOf(dayOf(task)) !== monday) continue;
    tally[task.recurringState === 'skipped' ? 'skipped' : 'done'] += 1;
  }
  return tally;
}

/** As semanas (segundas-feiras) que fecharam com esta ocorrência ainda aberta. A que já começou pela metade não conta. */
export function closedWeeks(task: TaskRecord, todayKey: string): string[] {
  if (!task.deadline) return [];
  const rule = task.recurringRule;
  const since = rule?.goalSince ? toDateKey(new Date(rule.goalSince)) : '';
  const end = rule?.endDate ? toDateKey(new Date(rule.endDate)) : '';
  const weeks: string[] = [];
  for (
    let monday = mondayOf(toDateKey(task.deadline));
    monday < mondayOf(todayKey);
    monday = addDays(monday, 7)
  ) {
    if (since > monday || (end && end < addDays(monday, 6))) continue;
    weeks.push(monday);
  }
  return weeks;
}

/**
 * A ocorrência que ficou aberta numa semana que já fechou passa para a semana de hoje: a pessoa ainda pode fazer, e a
 * segunda-feira não nasce atrasada. `null` quando não há o que mudar.
 */
export function carriedToWeek(task: TaskRecord, todayKey: string): TaskPatch | null {
  if (!task.deadline || !task.recurringRule) return null;
  const monday = mondayOf(todayKey);
  if (toDateKey(task.deadline) >= monday) return null;
  const end = task.recurringRule.endDate ? toDateKey(new Date(task.recurringRule.endDate)) : '';
  if (end && end < monday) return null;
  const missed = (task.recurringMissedBefore ?? 0) + closedWeeks(task, todayKey).length;
  return {
    ...goalStart(atTimeOf(monday, task.deadline), task.recurringRule),
    recurringMissedBefore: missed || undefined,
    late: false,
  };
}

export interface NextGoalOccurrence {
  date: Date;
  goalLeft: number;
}

/**
 * A partir de quando a meta vale, ao começar, mudar ou retomar a série: hoje se a semana ainda pede algo, senão a próxima
 * segunda. Um começo marcado para outra semana fica como está.
 */
export function goalFrom(
  series: TaskRecord[],
  rule: Rule,
  start: Date,
  todayKey: string,
): NextGoalOccurrence {
  const key = toDateKey(start) > todayKey ? toDateKey(start) : todayKey;
  if (mondayOf(key) > mondayOf(todayKey)) return { date: start, goalLeft: goalOf(rule) };
  const { done, skipped } = weekTally(series, mondayOf(todayKey));
  const left = goalOf(rule) - done - skipped;
  if (left > 0) return { date: atTimeOf(key, start), goalLeft: left };
  return { date: atTimeOf(addDays(mondayOf(todayKey), 7), start), goalLeft: goalOf(rule) };
}

/**
 * A seguinte, depois de concluir ou pular hoje: já amanhã, se a semana ainda pede; senão, na segunda. `last` é a data da
 * que acabou, para a série sempre andar para a frente. `null` depois da data final.
 */
export function nextGoalOccurrence(
  series: TaskRecord[],
  rule: Rule,
  last: Date,
  todayKey: string,
): NextGoalOccurrence | null {
  const { done, skipped } = weekTally(series, mondayOf(todayKey));
  const left = goalOf(rule) - done - skipped;
  const tomorrow = addDays(todayKey, 1);
  const nextMonday = addDays(mondayOf(todayKey), 7);
  const key = left > 0 && tomorrow < nextMonday ? tomorrow : nextMonday;
  const end = rule.endDate ? toDateKey(new Date(rule.endDate)) : '';
  if (end && key > end) return null;
  return { date: atTimeOf(key, last), goalLeft: key === nextMonday ? goalOf(rule) : left };
}

/**
 * Quando os dias que restam na semana são só os que faltam para a meta. Antes disso, ainda há dia livre, e o lembrete do
 * hábito não toca.
 */
export function goalIsTight(task: TaskRecord, todayKey: string): boolean {
  if (!task.deadline) return false;
  const daysLeft = diffDays(todayKey, toDateKey(task.deadline)) + 1;
  return daysLeft >= 1 && daysLeft <= (task.goalLeft ?? goalOf(task.recurringRule));
}
