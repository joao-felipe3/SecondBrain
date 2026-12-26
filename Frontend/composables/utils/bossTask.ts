import type { TaskLike } from '~/models/Task';

/** O topo da escala de dificuldade da tarefa (1 a 4). */
const BOSS_DIFFICULTY = 4;

/**
 * Chefe de Fase: a tarefa de marco ou a mais difícil. É a regra com que o Backend escolhe o inimigo da arena
 * (`classifyEntityKind`), lida aqui na própria tarefa para o mural não depender de outra busca. A manutenção não tem
 * inimigo.
 */
export function isBossTask(task: Pick<TaskLike, 'kind' | 'difficult' | 'milestoneId'>): boolean {
  if (task.kind === 'upkeep') return false;
  return Boolean(task.milestoneId) || Number(task.difficult ?? 0) >= BOSS_DIFFICULTY;
}
