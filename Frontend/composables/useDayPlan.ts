// Plano do dia para uma data: mostra na hora o cálculo local (sem rede) e troca pelo do servidor quando ele chega.
// O servidor sabe mais (dependências, a onda atual e o prazo do projeto); o local é o plano B e a primeira pintura.
import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { currentCharacter } from '~/composables/useCharacter';
import { capacityFactorFor } from '~/composables/utils/dayEnergy';
import { lightDayFor, type LightDayView } from '~/composables/utils/effort';
import { absenceOn, absences, type DaySpan } from '~/composables/utils/absence';
import {
  cyclePlanVersion,
  type CycleWeeks,
  type MakerSuggestedMinutes,
  type WeekIntensity,
} from '~/composables/useCyclePlan';
import { currentLightWeek, withLightWeek } from '~/composables/useLightWeek';
import { useSettings } from '~/composables/useSettings';
import { useAlertsStore } from '~/stores/alerts';
import { useTaskStore } from '~/stores/task';
import { getUserId } from '~/composables/utils/userId';
import {
  MAX_BLOCKS,
  MINIMAL_TODAY_MAX,
  TOP_LIMIT,
  atRisk,
  heldBackIds,
  minimalToday,
  suggestBlocks,
  topForToday,
  type Block,
  type RiskItem,
  type ScoredTask,
} from '~/composables/utils/dayPlan';
import { todayKey } from '~/composables/utils/dayKeys';
import type { Task } from '~/models/Task';

export interface CycleDayView {
  week: number;
  weeks: CycleWeeks;
  intensity: WeekIntensity;
  recoveryDay: boolean;
  capacityFactor: number;
  makerMinutes: MakerSuggestedMinutes;
  workType: string | null;
  weekFrom: string;
  weekTo: string;
}

export interface FlowHintView {
  zone: 'learning' | 'bored' | 'flow' | 'anxious';
  summary: string;
  detail: string;
  dailyGoalFactor: number;
}

/** O que o treino do dia muda (Fase 19, item 29). */
export interface TrainingDayView {
  capacityFactor: number;
  avoidDeepFocusWindow: { startMinute: number; endMinute: number; label: string } | null;
}

export interface DayPlanView {
  date: string;
  capacityMinutes: number;
  /** Antes do modo do dia (Fase 14); igual a `capacityMinutes` num dia normal. */
  baseCapacityMinutes: number;
  /** De onde veio a capacidade: da Rotina Invisível (livre menos folga), do pedido ou do padrão. */
  capacitySource?: 'routine' | 'query' | 'default';
  top: ScoredTask[];
  blocks: Block[];
  risks: RiskItem[];
  today: { shown: ScoredTask[]; hidden: ScoredTask[] };
  /** Survival, Sanidade crítica, dívida de manutenção ou dia de recuperação: missões pesadas fora das sugestões. */
  lightDay: LightDayView | null;
  /** O ritmo do plano de ciclo neste dia (semana pesada/média/leve, recuperação e sugestão de Bloco Maker). */
  cycleDay?: CycleDayView | null;
  /** Treino planejado ou feito no dia; vem só do servidor. */
  trainingDay?: TrainingDayView | null;
  /** Auditoria do nivelamento de Flow, quando ligado e fora da zona neutra (Fase 16, itens 18 e 21). */
  flowHint?: FlowHintView | null;
  /** A ausência que cobre o dia: o plano fica vazio. */
  away: DaySpan | null;
  /** De onde veio: o servidor (mais completo) ou o cálculo local. */
  source: 'server' | 'local';
}

const RELOAD_DELAY_MS = 500;
/** O que dizer quando a IA não pôde explicar; o plano das regras continua valendo. */
const EXPLAIN_NOTES: Record<string, string> = {
  'no-tasks': 'Não há tarefas no plano para explicar.',
  'daily-limit': 'O limite de explicações da IA de hoje acabou.',
  credits: 'A IA está sem crédito agora. O plano das regras continua valendo.',
  'rate-limit': 'A IA está ocupada. Tente de novo daqui a pouco.',
  'ai-error': 'A IA não respondeu agora. O plano das regras continua valendo.',
};
/** "Hoje curto" desligado: a lista inteira. */
const TODAY_UNLIMITED = 500;
/** Dias em que os alertas de risco já foram pedidos nesta sessão (o servidor também não duplica). */
const syncedAlertDays = new Set<string>();

/** O servidor devolve a tarefa enxuta com `id`; o app trabalha com `_id`. */
const withIds = <T extends { task: Task }>(item: T): T => ({
  ...item,
  task: { ...item.task, _id: item.task._id ?? item.task.id, id: item.task.id ?? item.task._id },
});

/** O plano como o servidor manda: servidor antigo pode não mandar tudo. */
type ServerPlan = Partial<Omit<DayPlanView, 'today' | 'source' | 'capacitySource'>> &
  Pick<DayPlanView, 'capacitySource'> & {
    today?: Partial<DayPlanView['today']>;
    lightWeek?: typeof currentLightWeek.value;
  };

/** A explicação do plano pela IA; sem ela, `reason` diz por quê. */
interface PlanExplained {
  available?: boolean;
  summary?: string;
  items?: { id: string; why: string }[];
  reason?: string;
}

function fromServer(data: ServerPlan): DayPlanView {
  return {
    date: String(data.date),
    capacityMinutes: Number(data.capacityMinutes),
    baseCapacityMinutes: Number(data.baseCapacityMinutes ?? data.capacityMinutes),
    capacitySource: data.capacitySource,
    top: (data.top ?? []).map(withIds),
    blocks: (data.blocks ?? []).map(withIds),
    risks: (data.risks ?? []).map(withIds),
    today: {
      shown: (data.today?.shown ?? []).map(withIds),
      hidden: (data.today?.hidden ?? []).map(withIds),
    },
    lightDay: data.lightDay ?? null,
    cycleDay: data.cycleDay ?? null,
    trainingDay: data.trainingDay ?? null,
    flowHint: data.flowHint ?? null,
    away: data.away ?? null,
    source: 'server',
  };
}

export function useDayPlan(date: Ref<string>) {
  const taskStore = useTaskStore();
  const { effective, ensureSettings } = useSettings();
  const capacity = computed(() => effective.value.dailyCapacityMinutes);
  const server = ref<DayPlanView | null>(null);
  /** Survival encolhe e o Berserk aceito aumenta a capacidade; a semana leve e o dia de recuperação também reduzem. */
  const dayFactor = computed(() => {
    const mode = capacityFactorFor(currentCharacter.value, date.value);
    const withLight = withLightWeek(mode, date.value);
    const sameDay = server.value?.date === date.value ? server.value : null;
    // como no servidor: o ciclo e o treino não se somam, vale o que mais reduz
    const reduction = Math.min(
      sameDay?.cycleDay?.capacityFactor ?? 1,
      sameDay?.trainingDay?.capacityFactor ?? 1,
    );
    if (reduction >= 1) return withLight;
    const base = mode > 1 ? mode * reduction : Math.min(mode, reduction);
    return Math.min(withLight, base);
  });
  const lightDay = computed(() => lightDayFor(currentCharacter.value, date.value));
  /** Tamanho da lista "Hoje": 7 no "Hoje curto"; desligado, todas. */
  const todayMax = computed(() => (effective.value.minimalToday ? MINIMAL_TODAY_MAX : TODAY_UNLIMITED));

  const local = computed<DayPlanView>(() => {
    const away = absenceOn(date.value);
    const tasks = away ? [] : taskStore.tasks;
    const today = away ? 0 : Math.round(capacity.value * dayFactor.value);
    const reason = lightDay.value;
    const heldIds = reason ? heldBackIds(tasks, date.value) : [];
    return {
      date: date.value,
      capacityMinutes: today,
      baseCapacityMinutes: capacity.value,
      top: topForToday(tasks, date.value, TOP_LIMIT, !!lightDay.value),
      blocks: suggestBlocks(tasks, date.value, today, MAX_BLOCKS, !!lightDay.value),
      risks: atRisk(tasks, date.value, capacity.value),
      today: minimalToday(tasks, date.value, todayMax.value),
      lightDay: reason && { reason, heldBack: heldIds.length, heldIds },
      cycleDay: null,
      flowHint: null,
      away,
      source: 'local',
    };
  });

  /** Com o que o plano do servidor foi pedido (tamanho do Hoje): se mudou, vale o local até chegar o novo. */
  let serverTodayMax = 0;
  const loading = ref(false);

  /** O plano do servidor só vale para a data e a capacidade com que foi pedido. */
  const plan = computed<DayPlanView>(() =>
    server.value &&
    server.value.date === date.value &&
    // com rotina, a capacidade é do servidor (livre menos folga) e difere da das configurações de propósito
    (server.value.capacitySource === 'routine' || server.value.baseCapacityMinutes === capacity.value) &&
    serverTodayMax === todayMax.value
      ? server.value
      : local.value,
  );

  /** Os parâmetros do plano: o dia e o fuso do cliente e o que vem das configurações. */
  const queryParams = () =>
    new URLSearchParams({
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

  let requestId = 0;
  async function load() {
    const id = ++requestId;
    loading.value = true;
    try {
      const params = queryParams();
      const asked = todayMax.value;
      const { data, error } = await useApi(`/day-plan?${params}`).get<ServerPlan>();
      if (id !== requestId) return; // chegou outra data ou outra mudança no meio
      if (!error && data?.date) {
        server.value = fromServer(data);
        serverTodayMax = asked;
        // chegando agora, muda o fator do dia, e o plano é pedido mais uma vez
        if (data.lightWeek !== undefined) currentLightWeek.value = data.lightWeek;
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
      // a cheia: o servidor aplica o modo do dia de novo
      capacityMinutes: String(view.baseCapacityMinutes),
      tzOffsetMinutes: String(new Date().getTimezoneOffset()),
      userId: getUserId(),
    });
    const { data, error } = await useApi(`/day-plan/alerts?${params}`).post<{ created: number }>({});
    if (!error && (data?.created ?? 0) > 0) void useAlertsStore().loadAlerts();
  }

  // ---- "Explicar com IA": sob demanda, só para o plano que está na tela
  const explanation = ref<{ summary: string; whyById: Record<string, string> } | null>(null);
  const explainNote = ref('');
  const explaining = ref(false);

  async function explain() {
    if (explaining.value || !plan.value.top.length) return;
    explaining.value = true;
    explainNote.value = '';
    try {
      const { data, error } = await useApi(`/day-plan/explain?${queryParams()}`).post<PlanExplained>({});
      if (!error && data?.available) {
        explanation.value = {
          summary: String(data.summary ?? ''),
          whyById: Object.fromEntries(
            (data.items ?? []).map((item) => [String(item.id), String(item.why)]),
          ),
        };
      } else {
        explanation.value = null;
        explainNote.value =
          EXPLAIN_NOTES[String(data?.reason ?? 'ai-error')] ?? EXPLAIN_NOTES['ai-error']!;
      }
    } catch {
      explainNote.value = EXPLAIN_NOTES['ai-error']!;
    } finally {
      explaining.value = false;
    }
  }

  // a explicação é do plano que a pediu: outro dia, ou outras tarefas no topo, e ela some
  watch(
    () => [date.value, plan.value.top.map((item) => item.task._id).join(',')],
    () => {
      explanation.value = null;
      explainNote.value = '';
    },
  );

  let timer: ReturnType<typeof setTimeout> | null = null;
  const reloadSoon = () => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void load();
    }, RELOAD_DELAY_MS);
  };

  if (import.meta.server) {
    // a página montada no servidor não tem o cookie da sessão (ADR-025): quem busca é o navegador
    loading.value = true;
  } else {
    void ensureSettings();
    void load();
  }
  // outra data, outra capacidade ou mudança nas tarefas: pede de novo (com pausa para juntar várias mudanças)
  watch(
    () => [
      date.value,
      capacity.value,
      dayFactor.value,
      lightDay.value,
      todayMax.value,
      effective.value.planWeightDeadline,
      effective.value.planWeightPriority,
      effective.value.planWeightWave,
      effective.value.planWeightDependencies,
      // o plano de algumas semanas: mudou, ou a pessoa desligou o empurrão dele
      cyclePlanVersion.value,
      absences.value,
      effective.value.mutedSuggestions?.includes('cycle-plan'),
      taskStore.tasks,
      taskStore.tasks.length,
    ],
    reloadSoon,
  );
  onBeforeUnmount(() => {
    if (timer !== null) clearTimeout(timer);
  });

  return { plan, dayFactor, loading, reload: load, explanation, explainNote, explaining, explain };
}

/** Só para os testes. */
export const resetDayPlanState = () => syncedAlertDays.clear();
