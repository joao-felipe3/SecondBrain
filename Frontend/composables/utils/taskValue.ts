import type { Task } from '~/models/Task';

/** Peso de valor da tarefa: prioridade x 2 + dificuldade x 5, a mesma conta do Backend (`taskValueWeight`). */
export const taskValueWeight = (task: Partial<Task> | null | undefined): number =>
  (Number(task?.priority) || 0) * 2 + (Number(task?.difficult) || 0) * 5;

export interface ProjectRef {
  _id?: string;
  id?: string;
  name?: string;
}

/** Id do projeto. O formulário da ficha troca o id pelo nome na tarefa aberta, então o nome também vale. */
function projectKey(project: unknown, projects: ProjectRef[]): string {
  if (!project) return '';
  if (typeof project === 'object') {
    const { _id, id } = project as ProjectRef;
    return String(_id ?? id ?? '');
  }
  const named = projects.find((p) => p.name === project);
  return String(named?._id ?? named?.id ?? project);
}

/** Hábito não conta: cada repetição somaria de novo e encolheria as outras. */
const isHabit = (task: Partial<Task>) =>
  task.microTaskType === 'habit' || Boolean(task.recurringRule || task.parentRecurringId);

export interface ValueContribution {
  weight: number;
  totalWeight: number;
  taskCount: number;
}

/** Quanto a tarefa pesa no projeto dela (concluídas incluídas); `null` sem projeto ou sem peso para comparar. */
export function valueContribution(
  task: Partial<Task> | null | undefined,
  tasks: Array<Partial<Task>>,
  projects: ProjectRef[] = [],
): ValueContribution | null {
  const project = projectKey(task?.project, projects);
  if (!task || !project || isHabit(task)) return null;
  const peers = tasks.filter((t) => projectKey(t.project, projects) === project && !isHabit(t));
  const totalWeight = peers.reduce((sum, t) => sum + taskValueWeight(t), 0);
  if (totalWeight <= 0) return null;
  return { weight: taskValueWeight(task), totalWeight, taskCount: peers.length };
}
