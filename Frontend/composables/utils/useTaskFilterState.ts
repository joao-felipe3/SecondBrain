// Estado compartilhado dos filtros novos do Mural (status, dificuldade, prazo) e da ordenação. Os três filtros antigos
// (projeto, tipo, prioridade) seguem chegando por props; estes vêm direto daqui, para o painel, o quadro e o
// contador do mural lerem o mesmo valor sem uma cadeia de props e eventos.
import { computed, reactive } from 'vue';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { useProjectStore } from '~/stores/project';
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
  areaFilter: string;
  sortKey: TaskSortKey;
  sortDirection: SortDirection;
}

const initial = (): ExtraFilterState => ({
  statusFilter: '',
  difficultyFilter: '',
  dueFilter: '',
  searchQuery: '',
  areaFilter: '',
  sortKey: '',
  sortDirection: 'asc',
});

const state = reactive<ExtraFilterState>(initial());

export function resetExtraTaskFilters() {
  Object.assign(state, initial());
}

export function useTaskFilterState() {
  const { areas, known } = useLifeAreas();
  /** Uma área apagada (de uma visão salva, por exemplo) não pode esconder tudo. */
  const areaFilter = computed(() =>
    known.value && !areas.value.some(({ id }) => id === state.areaFilter) ? '' : state.areaFilter,
  );
  const areaProjects = computed(
    () =>
      new Set(
        areaFilter.value
          ? useProjectStore()
              .projects.filter((project) => project.areaId === areaFilter.value)
              .map((project) => String(project._id))
          : [],
      ),
  );
  /** Só os filtros novos, no formato de `matchesTaskFilters` (junte com os antigos). */
  const extraFilters = computed<TaskFilters>(() => ({
    statusFilter: state.statusFilter,
    difficultyFilter: state.difficultyFilter,
    dueFilter: state.dueFilter,
    searchQuery: state.searchQuery,
    ...(areaFilter.value ? { areaFilter: areaFilter.value, areaProjects: areaProjects.value } : {}),
  }));
  const sort = computed<TaskSort>(() => ({ key: state.sortKey, direction: state.sortDirection }));
  /** Filtros novos ligados (a ordenação não conta como filtro). */
  const activeExtraCount = computed(
    () =>
      [
        state.statusFilter,
        state.difficultyFilter,
        state.dueFilter,
        state.searchQuery.trim(),
        areaFilter.value,
      ].filter(Boolean).length,
  );

  return { state, extraFilters, sort, activeExtraCount, reset: resetExtraTaskFilters };
}
