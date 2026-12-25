// Filtros do calendário. Estado próprio, separado dos filtros do mural: quem filtra aqui não muda o que o mural mostra.
// Vale para as tarefas, e o projeto escolhido também limita os prazos de projeto e as ondas.
import { computed, reactive } from 'vue';
import { matchesTaskFilters, type TaskFilters } from '~/composables/utils/taskFilters';
import type { DayKey } from '~/composables/utils/dayKeys';
import type { TaskLike } from '~/models/Task';

interface CalendarFilterState {
  projectFilter: string;
  statusFilter: string;
  priorityFilter: string;
  difficultyFilter: string;
}

const initial = (): CalendarFilterState => ({
  projectFilter: '',
  statusFilter: '',
  priorityFilter: '',
  difficultyFilter: '',
});

const state = reactive<CalendarFilterState>(initial());

export function resetCalendarFilters() {
  Object.assign(state, initial());
}

export function useCalendarFilters() {
  const filters = computed<TaskFilters>(() => ({ ...state }));
  const activeCount = computed(() => Object.values(state).filter(Boolean).length);

  /** Deixa passar só as tarefas que casam com os filtros ligados. */
  const filterTasks = (tasks: TaskLike[], today?: DayKey) =>
    activeCount.value === 0
      ? tasks
      : tasks.filter((task) => matchesTaskFilters(task, filters.value, today));

  /** Projetos e ondas: com um projeto escolhido, só os dele. */
  const matchesProject = (projectId: string | undefined) =>
    !state.projectFilter || projectId === state.projectFilter;

  return { state, filters, activeCount, filterTasks, matchesProject, reset: resetCalendarFilters };
}
