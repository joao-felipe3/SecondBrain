/**
 * Filtros do Mural de Contratos (projeto, tipo, prioridade), num lugar só.
 *
 * Antes, `layout/Main.vue` e `kanban/KanbanBoard.vue` repetiam a mesma filtragem, e a de prioridade
 * nunca casava: o filtro oferece 'high' | 'medium' | 'low', mas `task.priority` é o número 1..4 do
 * slider do TaskForm (o backend guarda `Number`). Aqui a faixa numérica vira o rótulo do filtro.
 *
 * Fase 5: também filtra por status, dificuldade e faixa de prazo, e ordena. O prazo é lido por dia local
 * (`taskDates.ts`), com o "hoje" como argumento.
 */
import { dayKey, type DayKey } from '~/composables/utils/dayKeys';
import { isWaiting } from '~/composables/utils/waiting';
import { daysUntilDue, dueWithin, isOverdue, isTaskDone } from '~/composables/utils/taskDates';
import type { MaybeTask, TaskLike } from '~/models/Task';

export type PriorityFilter = '' | 'high' | 'medium' | 'low';
export type StatusFilter = '' | 'todo' | 'doing' | 'review' | 'waiting' | 'done';
export type DifficultyFilter = '' | 'easy' | 'medium' | 'hard';
/** Faixa de prazo: atrasadas, vencem hoje, vencem nos próximos 7 dias (hoje incluído) ou sem prazo. */
export type DueFilter = '' | 'overdue' | 'today' | 'week' | 'none';
export type TaskSortKey = '' | 'deadline' | 'priority' | 'difficulty' | 'created';
export type SortDirection = 'asc' | 'desc';

export interface TaskFilters {
  projectFilter?: string;
  typeFilter?: string;
  priorityFilter?: string;
  statusFilter?: string;
  difficultyFilter?: string;
  dueFilter?: string;
  searchQuery?: string;
  areaFilter?: string;
  /** Os projetos da área escolhida: a tarefa sem área própria está na do projeto. */
  areaProjects?: ReadonlySet<string>;
}

export interface TaskSort {
  key: TaskSortKey;
  direction: SortDirection;
}

/** 1 = baixa, 2 = média, 3..4 = alta. Sem prioridade conta como baixa (comportamento antigo). */
export function priorityBucket(priority: unknown): Exclude<PriorityFilter, ''> {
  if (typeof priority === 'string' && ['high', 'medium', 'low'].includes(priority)) {
    return priority as Exclude<PriorityFilter, ''>;
  }
  const n = Number(priority);
  if (!Number.isFinite(n) || n <= 1) return 'low';
  if (n < 3) return 'medium';
  return 'high';
}

/** Status de exibição da tarefa: concluída conta como `done`, sem status conta como `todo`. */
export function taskStatusOf(task: MaybeTask): Exclude<StatusFilter, '' | 'waiting'> {
  if (isTaskDone(task)) return 'done';
  const status = task?.status;
  return status === 'doing' || status === 'review' ? status : 'todo';
}

export function matchesTaskFilters(
  task: MaybeTask,
  filters: TaskFilters,
  today: DayKey = dayKey(new Date()),
): boolean {
  if (filters.projectFilter && String(task?.project ?? '') !== filters.projectFilter) return false;

  if (filters.areaFilter) {
    const inside = task?.areaId
      ? task.areaId === filters.areaFilter
      : filters.areaProjects?.has(String(task?.project ?? ''));
    if (!inside) return false;
  }

  if (filters.searchQuery?.trim()) {
    const q = filters.searchQuery.trim().toLowerCase();
    const haystack = `${task?.name ?? ''} ${task?.description ?? ''}`.toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  if (filters.typeFilter) {
    const taskType = task?.microTaskType || 'task';
    if (taskType !== filters.typeFilter) return false;
  }

  if (filters.priorityFilter && priorityBucket(task?.priority) !== filters.priorityFilter) return false;

  // a que espera continua na coluna dela: aparece no filtro da coluna e no "Aguardando"
  if (filters.statusFilter === 'waiting' && !isWaiting(task)) return false;
  if (
    filters.statusFilter &&
    filters.statusFilter !== 'waiting' &&
    taskStatusOf(task) !== filters.statusFilter
  )
    return false;

  if (filters.difficultyFilter && difficultyBucket(task?.difficult) !== filters.difficultyFilter)
    return false;

  if (filters.dueFilter) {
    // enquanto espera, não vence
    if (filters.dueFilter !== 'none' && isWaiting(task)) return false;
    switch (filters.dueFilter) {
      case 'overdue':
        if (!isOverdue(task, today)) return false;
        break;
      case 'today':
        if (daysUntilDue(task, today) !== 0) return false;
        break;
      case 'week':
        if (!dueWithin(task, today, 7)) return false;
        break;
      case 'none':
        if (daysUntilDue(task, today) !== null) return false;
        break;
    }
  }

  return true;
}

/** Dificuldade 1..4 do slider do TaskForm: 1 = fácil, 2 = média, 3..4 = difícil. Sem valor conta como fácil. */
export function difficultyBucket(difficulty: unknown): Exclude<DifficultyFilter, ''> {
  const n = Number(difficulty);
  if (!Number.isFinite(n) || n <= 1) return 'easy';
  if (n < 3) return 'medium';
  return 'hard';
}

/** Quantos filtros estão ligados (para o contador do painel). */
export function countActiveFilters(filters: TaskFilters): number {
  return [
    filters.projectFilter,
    filters.areaFilter,
    filters.typeFilter,
    filters.priorityFilter,
    filters.statusFilter,
    filters.difficultyFilter,
    filters.dueFilter,
    filters.searchQuery?.trim(),
  ].filter(Boolean).length;
}

const timeOf = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const time = new Date(value as string | number | Date).getTime();
  return Number.isNaN(time) ? null : time;
};

/** Valor numérico de cada chave de ordenação; `null` = sem valor (vai sempre para o fim, em qualquer direção). */
function sortValue(task: MaybeTask, key: Exclude<TaskSortKey, ''>): number | null {
  switch (key) {
    case 'deadline': {
      const days = daysUntilDue(task, '1970-01-01');
      return days;
    }
    case 'priority':
    case 'difficulty': {
      const raw: unknown = key === 'priority' ? task?.priority : task?.difficult;
      const n = Number(raw);
      return raw === null || raw === undefined || raw === '' || !Number.isFinite(n) ? null : n;
    }
    case 'created':
      return timeOf(task?.createdAt);
  }
}

/**
 * Ordena sem alterar a lista recebida. Estável (empate mantém a ordem de antes) e quem não tem o valor da chave
 * (sem prazo, sem prioridade...) fica sempre no fim, tanto em ordem crescente quanto decrescente.
 */
export function sortTasks<T extends TaskLike>(tasks: T[], sort: TaskSort): T[] {
  if (!sort.key) return [...tasks];
  const key = sort.key;
  const sign = sort.direction === 'desc' ? -1 : 1;
  return tasks
    .map((task, index) => ({ task, index, value: sortValue(task, key) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return (a.value - b.value) * sign || a.index - b.index;
    })
    .map((entry) => entry.task);
}
