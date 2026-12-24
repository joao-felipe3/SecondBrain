import type { ProjectRepository } from '../../projects/repositories/project.repository';
import { idText } from '../../shared/events';

interface BoardTask {
  shelf?: unknown;
  project?: unknown;
  recurringRule?: unknown;
  isRecurringInstance?: unknown;
  parentRecurringId?: unknown;
}

const isRecurringTemplate = (task: BoardTask) =>
  Boolean(task.recurringRule) && task.isRecurringInstance === false && !task.parentRecurringId;

/**
 * As tarefas que podem cobrar prazo no jogo. Ficam de fora o modelo de hábito, o que a pessoa guardou, arquivou ou pausou,
 * e o que ficou num projeto encerrado.
 */
export async function tasksOnBoard<T extends object>(
  tasks: T[],
  projects: Pick<ProjectRepository, 'find'>,
): Promise<T[]> {
  const kept = tasks.filter((task: BoardTask) => !isRecurringTemplate(task) && !task.shelf);
  const projectOf = (task: BoardTask) => idText(task.project);
  const ids = [...new Set(kept.map(projectOf).filter(Boolean))];
  if (!ids.length) return kept;
  const archived = new Set(
    (await projects.find({ ids })).filter((p) => p.status === 'archived').map((p) => p.id),
  );
  return kept.filter((task) => !archived.has(projectOf(task)));
}
