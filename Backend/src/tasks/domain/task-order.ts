import type { TaskRecord } from './task.types';
import type { TaskFindOptions } from '../repositories/task.repository';

/** O prazo em milissegundos; sem prazo, fica depois de qualquer data. */
export const dueTimeOf = (task: Pick<TaskRecord, 'deadline'>): number =>
  task.deadline ? new Date(task.deadline).getTime() : Number.MAX_SAFE_INTEGER;

/** Sem o campo, vem antes na ordem crescente, como no Mongo; só o prazo ausente vai sempre para o fim. */
function sortValue(task: TaskRecord, field: string): number | string {
  const value = (task as unknown as Record<string, unknown>)[field];
  if (value instanceof Date) return value.getTime();
  return typeof value === 'number' || typeof value === 'string' ? value : -Infinity;
}

/** Ordena uma cópia. O primeiro campo decide, os seguintes desempatam. */
export function sortTasks(
  tasks: TaskRecord[],
  sort: NonNullable<TaskFindOptions['sort']>,
): TaskRecord[] {
  return [...tasks].sort((a, b) => {
    for (const [field, order] of sort) {
      if (field === 'deadline' && !a.deadline !== !b.deadline) return a.deadline ? -1 : 1;
      const va = sortValue(a, field);
      const vb = sortValue(b, field);
      if (va < vb) return -order;
      if (va > vb) return order;
    }
    return 0;
  });
}
