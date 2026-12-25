import { ConflictException } from '@nestjs/common';
import type { TaskRecord } from './task.types';

type Concludable = Pick<
  TaskRecord,
  'checklist' | 'microTaskType' | 'parentRecurringId' | 'recurringRule'
>;

/**
 * Por que a tarefa ainda não pode ser concluída, ou `null` se pode (Fase 2, requisito 5). Hábito conclui sem o
 * checklist. Item antigo, só texto, conta como aberto. A tela tem a mesma regra em `kanbanRules.ts`.
 */
export function openChecklistReason(task: Concludable): string | null {
  const isHabit =
    task.microTaskType === 'habit' || Boolean(task.parentRecurringId) || Boolean(task.recurringRule);
  const checklist = Array.isArray(task.checklist) ? task.checklist : [];
  if (isHabit || !checklist.length) return null;

  const total = checklist.length;
  const done = checklist.filter((entry) => typeof entry !== 'string' && entry?.completed).length;
  if (done === total) return null;
  const percentage = Math.round((done / total) * 100);
  return `Checklist incompleto: ${done}/${total} (${percentage}%). Complete todos os itens antes de concluir.`;
}

export function assertCanConclude(task: Concludable): void {
  const reason = openChecklistReason(task);
  if (reason) throw new ConflictException(reason);
}
