// As contas da tela da volta e da lista "o que venceria" (Fase 17B, itens 22 e 23), sem tela e sem rede.
import type { DaySpan } from '~/composables/utils/absence';
import { addDays, dayToDate, type DayKey } from '~/composables/utils/dayKeys';
import { scoreTask } from '~/composables/utils/dayPlan';
import { isTaskDone, taskDayKey } from '~/composables/utils/taskDates';
import { isOutOfPlay } from '~/composables/utils/waiting';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';

/** O que fazer com uma tarefa que venceu enquanto a pessoa estava fora. */
export type Fate = 'today' | 'monday' | 'undated' | 'archive' | 'keep';

export const MAX_FOCUS = 3;

/** O molde de uma recorrência não é uma tarefa do dia. */
const isTemplate = (task: any): boolean =>
  Boolean(task?.recurringRule) && task?.isRecurringInstance === false && !task?.parentRecurringId;

const isOpen = (task: any): boolean =>
  Boolean(task?._id) &&
  !isTaskDone(task) &&
  !isOutOfPlay(task) &&
  task.shelf !== 'paused' &&
  !isTemplate(task);

const byDay = (a: any, b: any): number =>
  taskDayKey(a)!.localeCompare(taskDayKey(b)!) ||
  String(a.name ?? '').localeCompare(String(b.name ?? ''), 'pt-BR');

/** As abertas com o prazo gravado dentro do período: não vencem nele. */
export function dueWithin(tasks: any[], { from, to }: DaySpan): any[] {
  return (tasks || [])
    .filter((task) => {
      const day = isOpen(task) ? taskDayKey(task) : null;
      return day !== null && from <= day && day <= to;
    })
    .sort(byDay);
}

/** As que têm o prazo gravado antes de hoje, da mais antiga para a mais nova. */
export const overdueOnReturn = (tasks: any[], today: DayKey): any[] =>
  (tasks || [])
    .filter((task) => {
      const day = isOpen(task) ? taskDayKey(task) : null;
      return day !== null && day < today;
    })
    .sort(byDay);

/** Todas as que podem ser foco, as mais urgentes primeiro. Hábito tem o próprio ritmo e fica de fora. */
export const focusOptions = (tasks: any[], today: DayKey): any[] =>
  (tasks || [])
    .filter((task) => isOpen(task) && !isHabitTask(task))
    .map((task) => scoreTask(task, today))
    .sort(
      (a, b) =>
        b.score - a.score || String(a.task.name ?? '').localeCompare(String(b.task.name ?? ''), 'pt-BR'),
    )
    .map(({ task }) => task);

export function nextMonday(today: DayKey): DayKey {
  const weekday = dayToDate(today).getDay();
  return addDays(today, (8 - weekday) % 7 || 7);
}

/** Sem data um hábito perderia a vez, e arquivar um dia dele não diz nada. */
export const fatesFor = (task: any): Fate[] =>
  isHabitTask(task) ? ['today', 'monday', 'keep'] : ['today', 'monday', 'undated', 'archive', 'keep'];

/** O que vale para a tarefa quando a pessoa não escolheu nada só para ela. */
export const defaultFate = (task: any, forAll: Fate): Fate => (isHabitTask(task) ? 'today' : forAll);

/** Separa as escolhas no formato do servidor. As que ficam como estão não vão. */
export function settle(items: Array<{ task: any; fate: Fate }>, today: DayKey) {
  const moves: Array<{ taskId: string; to: DayKey | null }> = [];
  const archiveTaskIds: string[] = [];
  for (const { task, fate } of items) {
    const taskId = String(task._id);
    if (fate === 'archive') archiveTaskIds.push(taskId);
    else if (fate === 'today') moves.push({ taskId, to: today });
    else if (fate === 'monday') moves.push({ taskId, to: nextMonday(today) });
    else if (fate === 'undated') moves.push({ taskId, to: null });
  }
  return { moves, archiveTaskIds };
}
