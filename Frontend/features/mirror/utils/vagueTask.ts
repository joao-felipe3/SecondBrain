import type { TaskLike } from '~/models/Task';

const MIN_DESCRIPTION = 20;
const filled = (value: unknown): boolean => typeof value === 'string' && value.trim().length > 0;

/** Sem critério, sem definição de pronto, sem passos e quase sem descrição: a mesma regra do servidor (`isVague`). */
export function isVagueTask(task: TaskLike): boolean {
  if (filled(task.definitionOfDone) || filled(task.successCriteria)) return false;
  if (Array.isArray(task.checklist) && task.checklist.length > 0) return false;
  return typeof task.description !== 'string' || task.description.trim().length < MIN_DESCRIPTION;
}
