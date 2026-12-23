import { onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import type {
  EvolutionPeriod,
  EvolutionProjectsView,
  EvolutionTimeView,
} from '~/features/evolution/utils/evolution';

export type LoadState = 'loading' | 'failed' | 'ready';

/** Os dados da tela Evolução. Trocar o período relê só o tempo; o andamento dos projetos é sempre o de hoje. */
export function useEvolution() {
  const period = ref<EvolutionPeriod>(12);
  const time = ref<EvolutionTimeView | null>(null);
  const timeState = ref<LoadState>('loading');
  const projects = ref<EvolutionProjectsView | null>(null);
  const projectsState = ref<LoadState>('loading');

  async function loadTime() {
    const asked = period.value;
    // com um gráfico já na tela, ele fica até o novo chegar
    if (!time.value) timeState.value = 'loading';
    const { data, error } = await useApi(`/evolution/time?weeks=${asked}`).get<EvolutionTimeView>();
    if (asked !== period.value) return; // a pessoa já pediu outro período
    if (error || !data?.weeks) {
      time.value = null;
      timeState.value = 'failed';
      return;
    }
    time.value = data;
    timeState.value = 'ready';
  }

  async function loadProjects() {
    projectsState.value = 'loading';
    const { data, error } = await useApi('/evolution/projects').get<EvolutionProjectsView>();
    const ok = !error && !!data?.projects;
    projects.value = ok ? data : null;
    projectsState.value = ok ? 'ready' : 'failed';
  }

  watch(period, loadTime);
  onMounted(() => Promise.all([loadTime(), loadProjects()]));

  return { period, time, timeState, loadTime, projects, projectsState, loadProjects };
}
