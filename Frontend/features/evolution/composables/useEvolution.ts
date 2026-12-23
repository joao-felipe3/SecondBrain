import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import type {
  EvolutionPeriod,
  EvolutionProjectsView,
  EvolutionTimeView,
} from '~/features/evolution/utils/evolution';
import type { EvolutionFocusView } from '~/features/evolution/utils/focus';
import type { EvolutionTasksView } from '~/features/evolution/utils/tasks';

export type LoadState = 'loading' | 'failed' | 'ready';
export type EvolutionTab = 'time' | 'focus' | 'tasks';

/** Uma leitura da tela. `isValid` recusa uma resposta que não tem o formato esperado. */
function useReading<T>(path: () => string, isValid: (data: T) => boolean) {
  const data = shallowRef<T | null>(null);
  const state = ref<LoadState>('loading');
  /** o endereço do que está na tela ou a caminho */
  let asked = '';

  async function load() {
    const url = path();
    asked = url;
    // com um gráfico já na tela, ele fica até o novo chegar
    if (!data.value) state.value = 'loading';
    const answer = await useApi(url).get<T>();
    if (asked !== url) return; // a pessoa já pediu outra coisa
    const ok = !answer.error && !!answer.data && isValid(answer.data);
    data.value = ok ? answer.data : null;
    state.value = ok ? 'ready' : 'failed';
  }
  /** Lê só se ainda não leu isto, ou se a última tentativa falhou. */
  const ensure = async () => {
    if (asked !== path() || state.value === 'failed') await load();
  };
  return { data, state, load, ensure };
}

/** Os dados da tela Evolução. Cada aba lê os seus quando abre; o andamento dos projetos é sempre o de hoje. */
export function useEvolution() {
  const tab = ref<EvolutionTab>('time');
  const period = ref<EvolutionPeriod>(12);
  const time = useReading<EvolutionTimeView>(
    () => `/evolution/time?weeks=${period.value}`,
    ({ weeks }) => Array.isArray(weeks),
  );
  const projects = useReading<EvolutionProjectsView>(
    () => '/evolution/projects',
    (data) => Array.isArray(data.projects),
  );
  const focus = useReading<EvolutionFocusView>(
    () => `/evolution/focus?weeks=${period.value}`,
    ({ troubles }) => Array.isArray(troubles),
  );

  const tasks = useReading<EvolutionTasksView>(
    () => `/evolution/tasks?weeks=${period.value}`,
    ({ stuck }) => Array.isArray(stuck),
  );

  const readings = { time: [time, projects], focus: [focus], tasks: [tasks] };
  const loadTab = () => Promise.all(readings[tab.value].map((reading) => reading.ensure()));
  watch([tab, period], loadTab);
  onMounted(loadTab);

  /** O último dia que entra nas contas, igual em todas as abas. */
  const until = computed(() => (time.data.value ?? focus.data.value ?? tasks.data.value)?.until ?? null);
  return { tab, period, time, projects, focus, tasks, until };
}
