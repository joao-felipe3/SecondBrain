// Regras do quadro de missões, sem tela: em que coluna cada tarefa cai, quando uma cumprida some,
// se uma troca de coluna é permitida e o "tremor" fixo da pilha de cartões. Usado por `KanbanBoard.vue`.
import { isPutAway } from '~/composables/utils/taskShelf';
import { isWaiting } from '~/composables/utils/waiting';
import type { MaybeTask, TaskLike } from '~/models/Task';

export type KanbanColumnStatus = 'todo' | 'doing' | 'done';
type TaskStatus = 'todo' | 'doing' | 'review' | 'done';

export function getTaskId(task: Pick<TaskLike, '_id' | 'id'> | null | undefined): string | null {
  const id = task?._id || task?.id;
  return id ? String(id) : null;
}

/** Coluna de uma tarefa: concluída vai para "done", revisão conta como "doing" e o resto cai em "todo". */
export const getEffectiveStatus = (task: MaybeTask): KanbanColumnStatus => {
  if (task?.isConcluded) return 'done';

  const status: TaskStatus | undefined = task?.status;
  if (status === 'done') return 'done';
  if (status === 'doing') return 'doing';
  if (status === 'review') return 'doing';
  if (status === 'todo') return 'todo';
  return 'todo';
};

/** Uma cumprida fica no quadro por 24 horas; sem data (ou com data inválida) ela continua visível. */
export function isDoneVisible(task: MaybeTask, now = Date.now()): boolean {
  const updatedAt = task?.statusUpdatedAt || task?.updatedAt || task?.createdAt;
  if (!updatedAt) return true;

  const updatedMs = new Date(updatedAt).getTime();
  if (!Number.isFinite(updatedMs)) return true;

  const oneDayMs = 24 * 60 * 60 * 1000;
  return now - updatedMs <= oneDayMs;
}

/** Por que a troca de coluna não pode acontecer (texto para o aviso), ou `null` se pode. */
export function getMoveBlockReason(task: MaybeTask, toStatus: KanbanColumnStatus): string | null {
  const isHabit =
    task?.microTaskType === 'habit' || Boolean(task?.parentRecurringId) || Boolean(task?.recurringRule);

  // Mirror backend rule: concluded tasks must stay in 'done'.
  if (task?.isConcluded) {
    return toStatus === 'done' ? null : 'Tarefa concluída não pode ser movida para fora de "Concluído".';
  }

  // Mirror backend rule (tasks/domain/completion-rule.ts): moving to done uses conclude flow.
  // Habits do not require checklist completion to be concluded.
  if (toStatus === 'done' && !isHabit) {
    const checklist = task?.checklist;
    if (Array.isArray(checklist) && checklist.length > 0) {
      // Checklist can be stored as `string[]` (legacy) or objects with { completed }.
      // Treat strings (and malformed entries) as incomplete items.
      let completed = 0;
      let total = 0;

      for (const entry of checklist) {
        total += 1;
        if (entry && typeof entry === 'object' && 'completed' in entry) {
          if (entry.completed) completed += 1;
        }
      }

      if (completed < total) {
        const pct = Math.round((completed / total) * 100);
        return `Checklist incompleto: ${completed}/${total} (${pct}%). Complete todos os itens antes de concluir.`;
      }
    }
  }

  return null;
}

/** Deslocamento fixo de cada cartão da pilha ("papéis jogados"): igual a cada renderização. */
export function getCardJitterStyle(idx: number) {
  const xPattern = [0, -8, 8, 2, -6, 3];
  const yPattern = [0, 10, -2, -12, 1, -14];
  const rPattern = [0, -0.6, 0.4, -0.35, 0.55, -0.25];

  const jx = xPattern[idx % xPattern.length];
  const jy = yPattern[idx % yPattern.length];
  const jr = rPattern[idx % rPattern.length];

  return {
    '--jx': `${jx}px`,
    '--jy': `${jy}px`,
    '--jr': `${jr}deg`,
    zIndex: String(200 + idx),
  };
}

/** Hábito (ou ocorrência de rotina): não conta para o limite de andamento e pode ir para "Em Andamento" sempre. */
export const isHabitTask = (task: MaybeTask): boolean =>
  task?.microTaskType === 'habit' || Boolean(task?.parentRecurringId) || Boolean(task?.recurringRule);

/** Quantas tarefas estão mesmo em andamento, sem contar `ignore`, os hábitos e as que esperam por alguém. */
export function countDoing(tasks: TaskLike[], ignore?: MaybeTask): number {
  return tasks.filter(
    (t) =>
      t !== ignore &&
      !isHabitTask(t) &&
      !t?.isConcluded &&
      !isWaiting(t) &&
      getEffectiveStatus(t) === 'doing',
  ).length;
}

/**
 * Limite de andamento (suave): ao mover para "Em Andamento" uma tarefa que ainda não está lá, se já há `limit` ou mais
 * tarefas em andamento, devolve o aviso a mostrar (a pessoa pode mover mesmo assim). `limit` 0 desliga o limite.
 */
export function getWipWarning(
  tasks: TaskLike[],
  task: TaskLike,
  toStatus: KanbanColumnStatus,
  limit: number,
): string | null {
  if (!(limit > 0) || toStatus !== 'doing') return null;
  if (isHabitTask(task) || isWaiting(task) || getEffectiveStatus(task) === 'doing') return null;
  const doing = countDoing(tasks, task);
  if (doing < limit) return null;
  return `Você já tem ${doing} ${doing === 1 ? 'missão' : 'missões'} em andamento (o limite é ${limit}). Terminar o que está aberto costuma render mais que abrir outra.`;
}

/** Texto do contador da coluna "Em Andamento": "2/3" com limite ligado, só "2" sem limite. */
export function wipCounterLabel(count: number, limit: number): string {
  return limit > 0 ? `${count}/${limit}` : String(count);
}

/** Ids dos projetos arquivados (encerrar um ciclo do jogo arquiva o projeto, P-05). */
export function archivedProjectIds(
  projects: ReadonlyArray<{ _id?: unknown; status?: string }>,
): Set<string> {
  return new Set(projects.filter((p) => p?.status === 'archived' && p._id).map((p) => String(p._id)));
}

/**
 * Tira do quadro as tarefas abertas guardadas, arquivadas ou de projeto arquivado; as cumpridas seguem a regra normal. As
 * tarefas não mudam: voltar da Estante ou desarquivar o projeto (ou reabrir o ciclo) as traz de volta.
 */
export function withoutArchivedOpenTasks<
  T extends { project?: unknown; isConcluded?: boolean; shelf?: string | null },
>(tasks: T[], archived: Set<string>): T[] {
  const projectId = (project: unknown) =>
    project && typeof project === 'object'
      ? String((project as { _id?: unknown })._id ?? '')
      : String(project ?? '');
  return tasks.filter(
    (task) => task.isConcluded === true || (!isPutAway(task) && !archived.has(projectId(task.project))),
  );
}

/** Quantas missões há em cada situação, pela conta do mural: sem os modelos de hábito e as cumpridas antigas. */
export function boardCounts(tasks: TaskLike[]): Record<KanbanColumnStatus, number> {
  const counts = { todo: 0, doing: 0, done: 0 };
  for (const task of tasks) {
    if (task?.recurringRule && task.isRecurringInstance === false && !task.parentRecurringId) continue;
    const status = getEffectiveStatus(task);
    if (status !== 'done' || isDoneVisible(task)) counts[status] += 1;
  }
  return counts;
}
