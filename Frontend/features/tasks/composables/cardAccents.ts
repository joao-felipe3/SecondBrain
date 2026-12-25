/**
 * Acentos diegéticos de cada folha do Mural de Contratos, por coluna:
 * - Contratos Abertos (todo): selo de cera vermelho;
 * - Em Andamento (doing): selo azul;
 * - Missões Cumpridas (done): selo verde, medalha e carimbo "CUMPRIDO".
 * Tarefas atrasadas (e não concluídas) são presas por uma adaga em vez do prego comum.
 */

import { dayKey } from '~/composables/utils/dayKeys';
import { isOverdue } from '~/composables/utils/taskDates';
import { isWaiting } from '~/composables/utils/waiting';
import type { TaskLike } from '~/models/Task';
export type AccentColumn = 'todo' | 'doing' | 'done';

export interface CardAccents {
  seal: 'red' | 'blue' | 'green';
  pin: 'dagger' | 'nail';
  medal: boolean;
  stamp: boolean;
}

const SEAL_BY_COLUMN: Record<AccentColumn, CardAccents['seal']> = {
  todo: 'red',
  doing: 'blue',
  done: 'green',
};

export function isTaskLate(task: TaskLike, now: Date = new Date()): boolean {
  if (!task || task.isConcluded || task.status === 'done' || isWaiting(task)) return false;
  if (task.late === true) return true;
  return isOverdue(task, dayKey(now));
}

export function getCardAccents(
  task: TaskLike,
  column: AccentColumn,
  now: Date = new Date(),
): CardAccents {
  const done = column === 'done';
  return {
    seal: SEAL_BY_COLUMN[column],
    pin: !done && isTaskLate(task, now) ? 'dagger' : 'nail',
    medal: done,
    stamp: done,
  };
}
