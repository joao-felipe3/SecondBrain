import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useApi } from '~/composables/api/useApi';
import type {
  EvolutionPeriod,
  EvolutionProjectsView,
  EvolutionTimeView,
} from '~/features/evolution/utils/evolution';
import type { EvolutionFocusView } from '~/features/evolution/utils/focus';
import type { EvolutionMonthView } from '~/features/evolution/utils/month';
import type { EvolutionTasksView } from '~/features/evolution/utils/tasks';

export type LoadState = 'loading' | 'failed' | 'ready';

export const EVOLUTION_TABS = [
  { value: 'time', label: 'Tempo' },
  { value: 'month', label: 'Mês' },
  { value: 'focus', label: 'Foco' },
  { value: 'tasks', label: 'Tarefas' },
  { value: 'rhythm', label: 'Ritmo' },
  { value: 'me', label: 'Sobre mim' },
  { value: 'log', label: 'Sessões' },
] as const;
export type EvolutionTab = (typeof EVOLUTION_TABS)[number]['value'];

const tabOf = (value: unknown): EvolutionTab | null =>
  EVOLUTION_TABS.find((option) => option.value === value)?.value ?? null;

/** A visão aberta fica no endereço (`?tab=rhythm`): outra tela pode abrir direto nela, e recarregar não a perde. */
function useTab() {
  const route = useRoute();
  const router = useRouter();
  const asked = () => tabOf(route?.query?.tab);
  const tab = ref<EvolutionTab>(asked() ?? 'time');
  watch(asked, (next) => {
    if (next) tab.value = next;
  });
  watch(tab, (next) => {
    if (next !== asked()) void router?.replace({ query: { ...route?.query, tab: next } });
  });
  return tab;
}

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
  const tab = useTab();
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

  /** O mês pedido (AAAA-MM). Vazio: o servidor escolhe, porque na primeira semana interessa o mês que acabou. */
  const askedMonth = ref('');
  const month = useReading<EvolutionMonthView>(
    () => `/evolution/month${askedMonth.value ? `?month=${askedMonth.value}` : ''}`,
    (data) => Array.isArray(data.projects),
  );

  // as visões sem leitura aqui são painéis que leem o que é deles
  const readings = {
    time: [time, projects],
    month: [month],
    focus: [focus],
    tasks: [tasks],
    rhythm: [],
    me: [tasks],
    log: [],
  };
  const loadTab = () => Promise.all(readings[tab.value].map((reading) => reading.ensure()));
  watch([tab, period, askedMonth], loadTab);
  onMounted(loadTab);

  /** O último dia que entra nas contas, igual em todas as abas. */
  const until = computed(() => (time.data.value ?? focus.data.value ?? tasks.data.value)?.until ?? null);
  return { tab, period, askedMonth, month, time, projects, focus, tasks, until };
}
