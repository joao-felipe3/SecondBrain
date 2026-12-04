// Plano do dia para uma data: mostra na hora o cálculo local (sem rede) e troca pelo do servidor quando ele chega.
// O servidor sabe mais (dependências, a onda atual e o prazo do projeto); o local é o plano B e a primeira pintura.
import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { useAlertsStore } from '~/stores/alerts';
import { useTaskStore } from '~/stores/task';
import { getUserId } from '~/composables/utils/userId';
import {
  MINIMAL_TODAY_MAX,
  atRisk,
  minimalToday,
  suggestBlocks,
  topForToday,
  type Block,
  type RiskItem,
  type ScoredTask,
} from '~/composables/utils/dayPlan';
import { todayKey } from '~/composables/utils/quickAddParser';

export interface DayPlanView {
  date: string;
  capacityMinutes: number;
  top: ScoredTask[];
  blocks: Block[];
  risks: RiskItem[];
  today: { shown: ScoredTask[]; hidden: ScoredTask[] };
  /** De onde veio: o servidor (mais completo) ou o cálculo local. */
  source: 'server' | 'local';
}

const RELOAD_DELAY_MS = 500;
/** "Hoje curto" desligado: a lista inteira. */
const TODAY_UNLIMITED = 500;
/** Dias em que os alertas de risco já foram pedidos nesta sessão (o servidor também não duplica). */
const syncedAlertDays = new Set<string>();

/** O servidor devolve a tarefa enxuta com `id`; o app trabalha com `_id`. */
const withIds = <T extends { task: any }>(item: T): T => ({
  ...item,
  task: { ...item.task, _id: item.task._id ?? item.task.id, id: item.task.id ?? item.task._id },
});

function fromServer(data: any): DayPlanView {
  return {
    date: String(data.date),
    capacityMinutes: Number(data.capacityMinutes),
    top: (data.top ?? []).map(withIds),
    blocks: (data.blocks ?? []).map(withIds),
    risks: (data.risks ?? []).map(withIds),
    today: {
      shown: (data.today?.shown ?? []).map(withIds),
      hidden: (data.today?.hidden ?? []).map(withIds),
    },
    source: 'server',
  };
}

export function useDayPlan(date: Ref<string>) {
  const taskStore = useTaskStore();
  const { effective, ensureSettings } = useSettings();
  const capacity = computed(() => effective.value.dailyCapacityMinutes);
  /** Tamanho da lista "Hoje": 7 no "Hoje curto"; desligado, todas. */
  const todayMax = computed(() => (effective.value.minimalToday ? MINIMAL_TODAY_MAX : TODAY_UNLIMITED));

  const local = computed<DayPlanView>(() => {
    const tasks = taskStore.tasks as any[];
    return {
      date: date.value,
      capacityMinutes: capacity.value,
      top: topForToday(tasks, date.value),
      blocks: suggestBlocks(tasks, date.value, capacity.value),
      risks: atRisk(tasks, date.value, capacity.value),
      today: minimalToday(tasks, date.value, todayMax.value),
      source: 'local',
    };
  });

  const server = ref<DayPlanView | null>(null);
  /** Com o que o plano do servidor foi pedido (tamanho do Hoje): se mudou, vale o local até chegar o novo. */
  let serverTodayMax = 0;
  const loading = ref(false);

  /** O plano do servidor só vale para a data e a capacidade com que foi pedido. */
  const plan = computed<DayPlanView>(() =>
    server.value &&
    server.value.date === date.value &&
    server.value.capacityMinutes === capacity.value &&
    serverTodayMax === todayMax.value
      ? server.value
      : local.value,
  );

  let requestId = 0;
  async function load() {
    const id = ++requestId;
    loading.value = true;
    try {
      const params = new URLSearchParams({
        date: date.value,
        capacityMinutes: String(capacity.value),
        tzOffsetMinutes: String(new Date().getTimezoneOffset()),
        userId: getUserId(),
        todayMax: String(todayMax.value),
        weightDeadline: String(effective.value.planWeightDeadline),
        weightPriority: String(effective.value.planWeightPriority),
        weightWave: String(effective.value.planWeightWave),
        weightDependencies: String(effective.value.planWeightDependencies),
      });
      const asked = todayMax.value;
      const { data, error } = await useApi(`/day-plan?${params}`).get();
      if (id !== requestId) return; // chegou outra data ou outra mudança no meio
      if (!error && data?.date) {
        server.value = fromServer(data);
        serverTodayMax = asked;
        void syncAlerts(server.value);
      }
    } catch {
      // sem servidor: fica com o plano local
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  /** Para hoje, pede ao servidor os alertas de risco (um por tarefa e por dia) e atualiza o painel de alertas. */
  async function syncAlerts(view: DayPlanView) {
    if (view.date !== todayKey() || !view.risks.length || syncedAlertDays.has(view.date)) return;
    syncedAlertDays.add(view.date);
    const params = new URLSearchParams({
      date: view.date,
      capacityMinutes: String(view.capacityMinutes),
      tzOffsetMinutes: String(new Date().getTimezoneOffset()),
      userId: getUserId(),
    });
    const { data, error } = await useApi(`/day-plan/alerts?${params}`).post({});
    if (!error && data?.created > 0) void useAlertsStore().loadAlerts();
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const reloadSoon = () => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void load();
    }, RELOAD_DELAY_MS);
  };

  void ensureSettings();
  void load();
  // outra data, outra capacidade ou mudança nas tarefas: pede de novo (com pausa para juntar várias mudanças)
  watch(
    () => [
      date.value,
      capacity.value,
      todayMax.value,
      effective.value.planWeightDeadline,
      effective.value.planWeightPriority,
      effective.value.planWeightWave,
      effective.value.planWeightDependencies,
      taskStore.tasks,
      taskStore.tasks.length,
    ],
    reloadSoon,
  );
  onBeforeUnmount(() => {
    if (timer !== null) clearTimeout(timer);
  });

  return { plan, loading, reload: load };
}

/** Só para os testes. */
export const resetDayPlanState = () => syncedAlertDays.clear();
