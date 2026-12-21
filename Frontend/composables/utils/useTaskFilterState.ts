// Estado compartilhado dos filtros novos do Mural (status, dificuldade, prazo) e da ordenação. Os três filtros antigos
// (projeto, tipo, prioridade) seguem chegando por props; estes vêm direto daqui, para o painel, o quadro e o
// contador do mural lerem o mesmo valor sem uma cadeia de props e eventos.
import { computed, reactive } from 'vue';
import type {
  DifficultyFilter,
  DueFilter,
  SortDirection,
  StatusFilter,
  TaskFilters,
  TaskSort,
  TaskSortKey,
} from '~/composables/utils/taskFilters';

interface ExtraFilterState {
  statusFilter: StatusFilter;
  difficultyFilter: DifficultyFilter;
  dueFilter: DueFilter;
  searchQuery: string;
  sortKey: TaskSortKey;
  sortDirection: SortDirection;
}

const initial = (): ExtraFilterState => ({
  statusFilter: '',
  difficultyFilter: '',
  dueFilter: '',
  searchQuery: '',
  sortKey: '',
  sortDirection: 'asc',
});

const state = reactive<ExtraFilterState>(initial());

export function resetExtraTaskFilters() {
  Object.assign(state, initial());
}

export function useTaskFilterState() {
  /** Só os filtros novos, no formato de `matchesTaskFilters` (junte com os antigos). */
  const extraFilters = computed<TaskFilters>(() => ({
    statusFilter: state.statusFilter,
    difficultyFilter: state.difficultyFilter,
    dueFilter: state.dueFilter,
    searchQuery: state.searchQuery,
  }));
  const sort = computed<TaskSort>(() => ({ key: state.sortKey, direction: state.sortDirection }));
  /** Filtros novos ligados (a ordenação não conta como filtro). */
  const activeExtraCount = computed(
    () =>
      [state.statusFilter, state.difficultyFilter, state.dueFilter, state.searchQuery.trim()].filter(
        Boolean,
      ).length,
  );

  return { state, extraFilters, sort, activeExtraCount, reset: resetExtraTaskFilters };
}
