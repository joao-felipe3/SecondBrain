// Opções dos filtros do mural. A gaveta mostra a lista e a placa do mural diz quais estão ligadas, com os mesmos nomes.
import { areaName, type LifeArea } from '~/composables/utils/lifeAreas';
import type { TaskFilters } from '~/composables/utils/taskFilters';

export interface FilterOption {
  title: string;
  value: string;
}

export const TYPE_OPTIONS: FilterOption[] = [
  { title: 'Todos', value: '' },
  { title: 'Hábito', value: 'habit' },
  { title: 'Subtarefa', value: 'subtask' },
  { title: 'Tarefa', value: 'task' },
];
export const PRIORITY_OPTIONS: FilterOption[] = [
  { title: 'Todos', value: '' },
  { title: 'Alta', value: 'high' },
  { title: 'Média', value: 'medium' },
  { title: 'Baixa', value: 'low' },
];
export const STATUS_OPTIONS: FilterOption[] = [
  { title: 'Todos', value: '' },
  { title: 'A fazer', value: 'todo' },
  { title: 'Em andamento', value: 'doing' },
  { title: 'Em revisão', value: 'review' },
  { title: 'Aguardando', value: 'waiting' },
  { title: 'Concluída', value: 'done' },
];
export const DIFFICULTY_OPTIONS: FilterOption[] = [
  { title: 'Todas', value: '' },
  { title: 'Fácil', value: 'easy' },
  { title: 'Média', value: 'medium' },
  { title: 'Difícil', value: 'hard' },
];
export const DUE_OPTIONS: FilterOption[] = [
  { title: 'Qualquer', value: '' },
  { title: 'Atrasadas', value: 'overdue' },
  { title: 'Vencem hoje', value: 'today' },
  { title: 'Próximos 7 dias', value: 'week' },
  { title: 'Sem prazo', value: 'none' },
];

const titleOf = (options: FilterOption[], value: string) =>
  options.find((option) => option.value === value)?.title ?? value;

/** Os filtros ligados, em palavras. A busca vem primeiro e "Média" ganha o nome do campo, que é ambíguo sozinho. */
export function describeActiveFilters(
  filters: TaskFilters,
  projects: { _id?: string; name?: string }[],
  areas: readonly LifeArea[] = [],
): string[] {
  const labels: string[] = [];
  const search = filters.searchQuery?.trim();
  if (search) labels.push(`“${search}”`);
  if (filters.dueFilter) labels.push(titleOf(DUE_OPTIONS, filters.dueFilter));
  if (filters.projectFilter) {
    const project = projects.find((p) => String(p._id) === filters.projectFilter);
    labels.push(`Projeto ${project?.name ?? 'escolhido'}`);
  }
  if (filters.areaFilter) labels.push(`Área ${areaName(areas, filters.areaFilter)}`);
  if (filters.typeFilter) labels.push(titleOf(TYPE_OPTIONS, filters.typeFilter));
  if (filters.statusFilter) labels.push(titleOf(STATUS_OPTIONS, filters.statusFilter));
  if (filters.priorityFilter) {
    labels.push(`Prioridade ${titleOf(PRIORITY_OPTIONS, filters.priorityFilter).toLowerCase()}`);
  }
  if (filters.difficultyFilter) {
    labels.push(`Dificuldade ${titleOf(DIFFICULTY_OPTIONS, filters.difficultyFilter).toLowerCase()}`);
  }
  return labels;
}
