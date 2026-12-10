// Estado da tela do dia: o orçamento da rotina, as âncoras, as missões do plano e onde cada uma foi alocada.
// A alocação (missão → janela) fica só neste aparelho, por dia: é um rascunho do dia, não um agendamento.
import { computed, onMounted, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import { addDays } from '~/composables/utils/dayKeys';
import { todayKey } from '~/composables/utils/quickAddParser';
import { useDayPlan } from '~/composables/useDayPlan';
import {
  allocateDay,
  chipsFrom,
  fitsWindow,
  overcommitOf,
  plannedMinutes,
  usedMinutes,
  type Assignments,
  type DayWindow,
} from '~/composables/utils/dayAllocation';
import { withLocks } from '~/composables/utils/anchorStack';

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
  status: 'upcoming' | 'due' | 'done' | 'unregistered';
  completedAt: string | null;
  stack: Array<{
    id: string;
    name: string;
    state: string;
    concluded: boolean;
    kind?: 'quest' | 'upkeep';
  }>;
  substitute: { blockId: string; name: string; start: number } | null;
}

const STORAGE_PREFIX = 'day-allocation:';

function readStored(date: string): Assignments {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + date);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Assignments) : {};
  } catch {
    return {};
  }
}

function writeStored(date: string, value: Assignments) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + date, JSON.stringify(value));
  } catch {
    // armazenamento bloqueado: o rascunho vale só até fechar a tela
  }
}

export function useDay(initialDate: string = todayKey()) {
  const date = ref(initialDate);
  const budget = ref<DayBudgetView | null>(null);
  const anchors = ref<AnchorDayItem[]>([]);
  const loading = ref(false);
  const assignments = ref<Assignments>({});

  const { plan } = useDayPlan(date);
  const planChips = computed(() =>
    chipsFrom(
      plan.value.top.map((item) => item.task),
      plan.value.blocks.map((block) => block.task),
      plan.value.today.shown.map((item) => item.task),
    ),
  );
  const chips = computed(() => withLocks(planChips.value, anchors.value));
  const windows = computed<DayWindow[]>(() => budget.value?.windows ?? []);
  const freeMinutes = computed(() => budget.value?.freeMinutes ?? 0);
  const capacityMinutes = computed(() => budget.value?.plannableMinutes ?? plan.value.capacityMinutes);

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

  const used = (index: number) => usedMinutes(index, placed.value, chips.value);
  const chipsIn = (index: number) => chips.value.filter((chip) => placed.value[chip.id] === index);

  async function load() {
    loading.value = true;
    const userId = getUserId();
    const tz = new Date().getTimezoneOffset();
    const day = date.value;
    const [b, a] = await Promise.all([
      useApi(`/routine/${userId}/budget?date=${day}`).get(),
      useApi(`/anchors/${userId}/day?date=${day}&tzOffsetMinutes=${tz}`).get(),
    ]);
    if (day !== date.value) return; // mudou de dia no meio
    budget.value = b.data && !b.error ? (b.data as DayBudgetView) : null;
    anchors.value = a.data && !a.error ? ((a.data.anchors ?? []) as AnchorDayItem[]) : [];
    loading.value = false;
  }

  function persist() {
    writeStored(date.value, assignments.value);
  }

  /** Coloca (ou move) uma ficha numa janela. Devolve false se não cabe. */
  function assign(chipId: string, index: number): boolean {
    const chip = chips.value.find((c) => c.id === chipId);
    if (!chip || !fitsWindow(windows.value, index, chip, placed.value, chips.value)) return false;
    assignments.value = { ...placed.value, [chipId]: index };
    persist();
    return true;
  }

  function unassign(chipId: string) {
    const { [chipId]: _removed, ...rest } = placed.value;
    assignments.value = rest;
    persist();
  }

  /** "Distribuir dia": as regras acomodam o que ainda está na bandeja, sem mexer no que já foi posto à mão. */
  function distribute() {
    const result = allocateDay(windows.value, chips.value, capacityMinutes.value, placed.value);
    assignments.value = result.assignments;
    persist();
    return result.unplaced.length;
  }

  function clearDay() {
    assignments.value = {};
    persist();
  }

  async function completeAnchor(blockId: string): Promise<boolean> {
    const { error } = await useApi(`/anchors/${getUserId()}/complete`).post({
      blockId,
      day: date.value,
    });
    if (error) return false;
    await load();
    return true;
  }

  const go = (days: number) => (date.value = addDays(date.value, days));
  const isToday = computed(() => date.value === todayKey());

  watch(date, () => {
    assignments.value = readStored(date.value);
    void load();
  });
  onMounted(() => {
    assignments.value = readStored(date.value);
    void load();
  });

  return {
    date,
    isToday,
    budget,
    anchors,
    loading,
    plan,
    chips,
    windows,
    tray,
    placed,
    planned,
    overcommit,
    freeMinutes,
    capacityMinutes,
    used,
    chipsIn,
    load,
    assign,
    unassign,
    distribute,
    clearDay,
    completeAnchor,
    go,
    goToday: () => (date.value = todayKey()),
  };
}
