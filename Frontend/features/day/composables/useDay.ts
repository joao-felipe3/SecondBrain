// Estado da tela do dia: o orçamento da rotina, as âncoras, as missões do plano e onde cada uma foi alocada.
// A alocação (missão → janela) é um rascunho do dia, não um agendamento; `dayLayout.ts` a guarda no servidor.
import { computed, onMounted, ref, watch, onScopeDispose } from 'vue';
import { onReconnect } from '~/composables/offline/connection';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import { addDays, todayKey } from '~/composables/utils/dayKeys';
import { useDayPlan } from '~/composables/useDayPlan';
import { lightWeekOn } from '~/composables/useLightWeek';
import {
  allocateDay,
  chipsFrom,
  overcommitOf,
  plannedMinutes,
  usedMinutes,
  MISSION_WINDOW_MINUTES,
  type Assignments,
  type DayWindow,
} from '~/composables/utils/dayAllocation';
import { stackedQuests, withLocks } from '~/composables/utils/anchorStack';
import { insertChip, nextFive, rescheduleFrom, windowsFrom } from '~/composables/utils/dayMoves';
import { dayRange, doneBlocks, type DoneBlock } from '~/composables/utils/dayDone';
import { useTaskStore } from '~/stores/task';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { useDayEffort } from '~/features/day/composables/useDayEffort';
import { cachedLayout, pullLayout, saveLayout } from '~/features/day/composables/dayLayout';

export interface DayBudgetView {
  date: string;
  wakeMinute: number;
  bedMinute: number;
  awakeMinutes: number;
  routineMinutes: number;
  freeMinutes: number;
  reserveMinutes: number;
  plannableMinutes: number;
  longestWindowMinutes: number;
  windows: DayWindow[];
  fixed: Array<{
    blockId: string;
    name: string;
    kind: string;
    isAnchor: boolean;
    /** Compromisso de data única, marcado no Calendário. */
    isCommitment?: true;
    start: number;
    end: number;
  }>;
  hasRoutine: boolean;
}

export interface AnchorDayItem {
  blockId: string;
  name: string;
  kind: string;
  start: number;
  end: number;
  status: 'upcoming' | 'due' | 'done' | 'skipped' | 'unregistered';
  completedAt: string | null;
  /** Marcada muito depois do horário: vale como feita, sem Combo. */
  late?: boolean;
  stack: Array<{
    id: string;
    name: string;
    state: string;
    concluded: boolean;
    kind?: 'quest' | 'upkeep';
  }>;
  substitute: { blockId: string; name: string; start: number } | null;
}

export function useDay(initialDate: string = todayKey()) {
  const date = ref(initialDate);
  const budget = ref<DayBudgetView | null>(null);
  const anchors = ref<AnchorDayItem[]>([]);
  const loading = ref(false);
  const done = ref<DoneBlock[]>([]);
  const assignments = ref<Assignments>({});

  const { plan, dayFactor } = useDayPlan(date);
  /** Hoje está marcado como dia de recuperação deliberada no plano de ciclo? */
  const recoveryDay = computed(
    () =>
      !!plan.value.cycleDay?.recoveryDay &&
      dayFactor.value <= (plan.value.cycleDay?.capacityFactor ?? 1),
  );
  /** É a semana leve (por carga ou planejada no ciclo) que está mudando a capacidade? */
  const lightWeek = computed(() => {
    if (recoveryDay.value) return false;
    const week = lightWeekOn(date.value);
    if (week && dayFactor.value >= week.factor) return true;
    const cycle = plan.value.cycleDay;
    return cycle?.intensity === 'light' && dayFactor.value >= cycle.capacityFactor;
  });
  const taskStore = useTaskStore();
  /** A Quest presa traz a duração da tarefa de verdade; sem ela carregada, vale um pomodoro. */
  const prepared = computed(() =>
    stackedQuests(anchors.value).map(
      (item) => taskStore.tasks.find((t) => String(t._id ?? t.id) === item.id) ?? item,
    ),
  );
  /** Os focos aceitos da sugestão da noite: vêm primeiro, mesmo que o plano não os tenha escolhido. */
  const focusIds = ref<string[]>([]);
  const focuses = computed(() =>
    focusIds.value.flatMap(
      (id) => taskStore.tasks.find((t) => String(t._id ?? t.id) === id && !t.isConcluded) ?? [],
    ),
  );
  /** A pesada que já tinha janela fica nela: o dia leve só tira das sugestões. */
  const kept = computed(() => {
    const held = plan.value.lightDay?.heldIds ?? [];
    return taskStore.tasks.filter((t) => {
      const id = String(t._id ?? t.id);
      return held.includes(id) && assignments.value[id] !== undefined;
    });
  });
  const planChips = computed(() =>
    chipsFrom(
      focuses.value,
      plan.value.top.map((item) => item.task),
      plan.value.blocks.map((block) => block.task),
      plan.value.today.shown.map((item) => item.task),
      kept.value,
      prepared.value,
    ),
  );
  const chips = computed(() => withLocks(planChips.value, anchors.value));
  const resumeAt = ref<number | null>(null);
  const windows = computed<DayWindow[]>(() => windowsFrom(budget.value?.windows ?? [], resumeAt.value));
  const freeMinutes = computed(() => budget.value?.freeMinutes ?? 0);
  const capacityMinutes = computed(() =>
    budget.value
      ? Math.round(budget.value.plannableMinutes * dayFactor.value)
      : plan.value.capacityMinutes,
  );

  /** Só vale a alocação de fichas e janelas que ainda existem (a rotina pode ter mudado). */
  const placed = computed<Assignments>(() => {
    const ids = new Set(chips.value.map((chip) => chip.id));
    return Object.fromEntries(
      Object.entries(assignments.value).filter(([id, index]) => ids.has(id) && windows.value[index]),
    );
  });
  const tray = computed(() => chips.value.filter((chip) => placed.value[chip.id] === undefined));
  const planned = computed(() => plannedMinutes(placed.value, chips.value));
  const overcommit = computed(() => overcommitOf(planned.value, freeMinutes.value));

  const { fit: energyFit, forecastOf, nudge, loadEffort } = useDayEffort(date, chips, windows, placed);

  const used = (index: number) => usedMinutes(index, placed.value, chips.value);
  /** Na ordem da janela (a das chaves da alocação), não a do plano. */
  const chipsIn = (index: number) =>
    Object.keys(placed.value)
      .filter((id) => placed.value[id] === index)
      .map((id) => chips.value.find((chip) => chip.id === id)!);

  async function load() {
    loading.value = true;
    const userId = getUserId();
    const tz = new Date().getTimezoneOffset();
    const day = date.value;
    const [b, a] = await Promise.all([
      useApi(`/routine/${userId}/budget?date=${day}`).get<DayBudgetView>(),
      useApi(`/anchors/${userId}/day?date=${day}&tzOffsetMinutes=${tz}`).get<{
        anchors?: AnchorDayItem[];
      }>(),
    ]);
    if (day !== date.value) return; // mudou de dia no meio
    budget.value = b.data && !b.error ? b.data : null;
    anchors.value = a.data && !a.error ? (a.data.anchors ?? []) : [];
    loading.value = false;
  }

  // aberto sem internet, o dia pode ter ficado sem a rotina
  onScopeDispose(
    onReconnect(() => {
      void load();
      void refreshLayout();
    }),
  );
  // o dia foi mexido em outro aparelho (ou aba)
  onScopeDispose(onLiveView('day-layout', () => void refreshLayout()));
  // um compromisso muda as janelas, e o servidor acerta a distribuição junto
  onScopeDispose(
    onLiveView('commitments', () => {
      void load();
      void refreshLayout();
    }),
  );

  /** Mostra o que está no navegador e troca pelo do servidor quando ele responde. */
  function openLayout() {
    const local = cachedLayout(date.value);
    assignments.value = local.assignments;
    resumeAt.value = local.resumeAt;
    void refreshLayout();
  }

  async function refreshLayout() {
    const day = date.value;
    const saved = await pullLayout(day);
    if (!saved || day !== date.value) return;
    assignments.value = saved.assignments;
    resumeAt.value = saved.resumeAt;
  }

  /** Os blocos de foco que já aconteceram no dia mostrado; falha silenciosa: é só um registro. */
  async function loadDone() {
    const day = date.value;
    const { from, to } = dayRange(day);
    const { data, error } = await useApi(
      `/pomodoro/sessions/${getUserId()}?from=${from}&to=${to}`,
    ).get();
    if (day === date.value && !error) done.value = doneBlocks(data);
  }

  function persist() {
    void saveLayout(date.value, { assignments: assignments.value, resumeAt: resumeAt.value });
  }

  function replace(next: Assignments) {
    assignments.value = next;
    persist();
  }

  /** Coloca, move ou reordena; quem não couber é empurrado. `null`: a missão não entra nessa janela. */
  function move(chipId: string, index: number, position?: number) {
    const result = insertChip(windows.value, chips.value, placed.value, chipId, index, position);
    if (result) replace(result.assignments);
    return result;
  }

  function unassign(chipId: string) {
    const { [chipId]: _removed, ...rest } = placed.value;
    assignments.value = rest;
    persist();
  }

  /**
   * "Atrasei, reorganizar": o dia passa a começar em `minute`. O que está nas janelas é refeito, na mesma ordem, no
   * tempo que resta.
   */
  function reschedule(minute: number) {
    // o que estava guardado, antes de encolher as janelas
    const before = { ...placed.value };
    resumeAt.value = nextFive(minute);
    const result = rescheduleFrom(windows.value, chips.value, before, resumeAt.value);
    replace(result.assignments);
    return result;
  }

  /**
   * "Distribuir dia": as regras acomodam o que ainda está na bandeja, sem mexer no que já foi posto à mão. Hoje
   * (`minute` informado), nada é posto em hora que já passou.
   */
  function distribute(minute?: number) {
    const left = minute === undefined ? [] : reschedule(minute).returned;
    const free = windows.value.reduce(
      (sum, w) => (w.minutes >= MISSION_WINDOW_MINUTES ? sum + w.minutes : sum),
      0,
    );
    const capacity =
      minute === undefined
        ? capacityMinutes.value
        : Math.min(capacityMinutes.value, Math.floor(free * 0.8));
    const result = allocateDay(windows.value, chips.value, capacity, placed.value);
    assignments.value = result.assignments;
    persist();
    return new Set([...left, ...result.unplaced]).size;
  }

  function clearDay() {
    assignments.value = {};
    resumeAt.value = null;
    persist();
  }

  /** Volta ao que era antes de uma mudança (o "Desfazer"). */
  function restore(snapshot: { placed: Assignments; resumeAt: number | null }) {
    resumeAt.value = snapshot.resumeAt;
    replace(snapshot.placed);
  }

  /** Responde à âncora: aconteceu ou, numa refeição, `skipped` (pulei). */
  async function completeAnchor(blockId: string, skipped = false): Promise<boolean> {
    const { error } = await useApi(`/anchors/${getUserId()}/complete`).post({
      blockId,
      day: date.value,
      tzOffsetMinutes: new Date().getTimezoneOffset(),
      ...(skipped && { skipped }),
    });
    if (error) return false;
    await load();
    return true;
  }

  /** Desfaz a resposta dada por engano. */
  async function undoAnchor(blockId: string, day = date.value): Promise<boolean> {
    const path = `/anchors/${getUserId()}/complete/${encodeURIComponent(blockId)}?date=${day}`;
    const { error } = await useApi(path).remove();
    if (error) return false;
    await load();
    return true;
  }

  const go = (days: number) => (date.value = addDays(date.value, days));
  const isToday = computed(() => date.value === todayKey());
  /** O dia ainda não chegou: dá para planejar, mas não para marcar uma âncora. */
  const isFuture = computed(() => date.value > todayKey());

  watch(date, () => {
    openLayout();
    done.value = [];
    void load();
    void loadDone();
  });
  onMounted(() => {
    openLayout();
    void load();
    void loadDone();
    void loadEffort();
  });

  return {
    date,
    isToday,
    isFuture,
    budget,
    anchors,
    loading,
    done,
    loadDone,
    plan,
    chips,
    windows,
    tray,
    placed,
    planned,
    overcommit,
    freeMinutes,
    capacityMinutes,
    dayFactor,
    lightWeek,
    recoveryDay,
    energyFit,
    forecastOf,
    nudge,
    used,
    chipsIn,
    focusIds,
    load,
    refreshLayout,
    move,
    reschedule,
    replace,
    restore,
    resumeAt,
    unassign,
    distribute,
    clearDay,
    completeAnchor,
    undoAnchor,
    go,
    goToday: () => (date.value = todayKey()),
  };
}
