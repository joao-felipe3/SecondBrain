// Estado do painel "Encerrar o dia": um só para a sala inteira (o toque na âncora "Chegar em casa", o botão da mesa e a
// versão rápida da manhã abrem o mesmo painel). O servidor monta a lista; aqui só se escolhe o destino de cada coisa.
import { computed, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { offerRestore } from '~/composables/useTaskArchive';
import { getUserId } from '~/composables/utils/userId';
import { addDays, todayKey } from '~/composables/utils/dayKeys';
import { cachedLayout } from '~/features/day/composables/dayLayout';
import {
  DEFAULT_DESTINATION,
  LATE_DISMISSED_KEY,
  isMorning,
  markClosedHere,
  stepsFromText,
  wasClosedHere,
  type ClosingDestination,
} from '~/composables/utils/dayClosing';

export interface ClosingTask {
  id: string;
  name: string;
  kind: 'quest' | 'upkeep';
  minutes: number;
}

export interface ClosingView {
  day: string;
  closed: { closedAt: string; late: boolean; preparedCount: number; shelvedCount: number } | null;
  pending: ClosingTask[];
  suggestions: ClosingTask[];
  tomorrow: {
    day: string;
    anchor: { blockId: string; name: string; start: number } | null;
    slots: number;
  };
  parkedCount: number;
}

export interface ClosingResult {
  day: string;
  alreadyClosed: boolean;
  prepared: Array<{ taskId: string; name: string; anchored: boolean }>;
  items: Array<{ taskId: string; name: string; destination: ClosingDestination }>;
  notAnchored: string[];
}

export interface PrepareEntry {
  /** Tarefa que já existe; sem ela, `name` vira uma tarefa nova. */
  taskId?: string;
  name: string;
}

const open = ref(false);
const day = ref(todayKey());
const late = ref(false);
const view = ref<ClosingView | null>(null);
const loading = ref(false);
const saving = ref(false);
const failed = ref(false);
const result = ref<ClosingResult | null>(null);
/** De manhã, com o dia anterior aberto e algo a resolver nele: oferece a versão rápida (sem insistir). */
const lateOffer = ref(false);

const destinations = ref<Record<string, ClosingDestination>>({});
const steps = ref<Record<string, string>>({});
const prepare = ref<PrepareEntry[]>([]);
/** Contexto livre por tarefa ("só tenho o celular"), enviado à IA junto com o que a tarefa já diz. */
const hints = ref<Record<string, string>>({});
/** Tarefa com pedido de passos em andamento e o aviso do último pedido que não deu. */
const suggestingId = ref<string | null>(null);
const suggestNotice = ref<Record<string, string>>({});

const SUGGEST_UNAVAILABLE: Record<string, string> = {
  'daily-limit': 'O limite de sugestões de hoje acabou. Escreva os passos à mão.',
  credits: 'A IA está sem créditos agora. Escreva os passos à mão.',
  'rate-limit': 'A IA está ocupada. Tente de novo em instantes.',
  'ai-error': 'A IA não conseguiu sugerir passos. Escreva à mão ou tente com mais contexto.',
};

/** Ids das tarefas distribuídas no dia. O servidor só os usa se a distribuição ainda não subiu. */
const allocatedIds = (forDay: string) => Object.keys(cachedLayout(forDay).assignments);

export function useDayClosing() {
  /** Quantas vagas de âncora sobram em amanhã depois do preparo e das pendências marcadas como "Amanhã". */
  const slotsLeft = computed(() => {
    const total = view.value?.tomorrow.slots ?? 0;
    if (!view.value?.tomorrow.anchor) return 0;
    const anchoredPending = Object.values(destinations.value).filter((d) => d === 'anchor').length;
    return Math.max(0, total - prepare.value.length - anchoredPending);
  });

  const destinationOf = (taskId: string): ClosingDestination =>
    destinations.value[taskId] ?? DEFAULT_DESTINATION;

  function setDestination(taskId: string, destination: ClosingDestination) {
    if (destination === 'anchor' && destinationOf(taskId) !== 'anchor' && slotsLeft.value <= 0) return;
    destinations.value = { ...destinations.value, [taskId]: destination };
  }

  function togglePrepare(entry: PrepareEntry): boolean {
    const index = prepare.value.findIndex((p) =>
      entry.taskId ? p.taskId === entry.taskId : !p.taskId && p.name === entry.name,
    );
    if (index >= 0) {
      prepare.value = prepare.value.filter((_, i) => i !== index);
      return true;
    }
    if (prepare.value.length >= 3) return false;
    prepare.value = [...prepare.value, entry];
    return true;
  }

  async function show(forDay: string = todayKey(), options: { late?: boolean } = {}) {
    day.value = forDay;
    late.value = options.late === true;
    result.value = null;
    destinations.value = {};
    steps.value = {};
    hints.value = {};
    suggestNotice.value = {};
    prepare.value = [];
    view.value = null;
    failed.value = false;
    open.value = true;
    await refresh();
  }

  async function refresh() {
    loading.value = true;
    const tz = new Date().getTimezoneOffset();
    const ids = allocatedIds(day.value).join(',');
    const query = `date=${day.value}&tzOffsetMinutes=${tz}${ids ? `&taskIds=${encodeURIComponent(ids)}` : ''}`;
    const { data, error } = await useApi(`/closing/${getUserId()}/day?${query}`).get();
    loading.value = false;
    if (error || !data) {
      failed.value = true;
      return;
    }
    view.value = data as ClosingView;
    if (view.value.closed) markClosedHere(day.value);
  }

  function offerArchiveUndo({ items, alreadyClosed }: ClosingResult) {
    const archived = alreadyClosed ? [] : (items ?? []).filter((item) => item.destination === 'archive');
    if (!archived.length) return;
    offerRestore(
      archived.length === 1
        ? `“${archived[0]!.name}” foi arquivada.`
        : `${archived.length} tarefas arquivadas.`,
      archived.map((item) => item.taskId),
    );
  }

  async function close(): Promise<ClosingResult | null> {
    if (!view.value || saving.value) return null;
    saving.value = true;
    const body = {
      day: day.value,
      tzOffsetMinutes: new Date().getTimezoneOffset(),
      late: late.value,
      prepare: prepare.value.map((p) => (p.taskId ? { taskId: p.taskId } : { name: p.name })),
      items: view.value.pending.map((task) => ({
        taskId: task.id,
        destination: destinationOf(task.id),
        ...(destinationOf(task.id) === 'split' && steps.value[task.id]
          ? { steps: steps.value[task.id]!.split(/[\n;]/) }
          : {}),
      })),
    };
    const { data, error } = await useApi(`/closing/${getUserId()}/close`).post(body);
    saving.value = false;
    if (error || !data) return null;
    markClosedHere(day.value);
    result.value = data as ClosingResult;
    offerArchiveUndo(result.value);
    return result.value;
  }

  /** Tarefas concluídas com o painel aberto (Fase 15A): deixam de ser pendência ou preparo. */
  function dropTasks(ids: string[]) {
    if (!view.value || !ids.length) return;
    const gone = new Set(ids);
    view.value = {
      ...view.value,
      pending: view.value.pending.filter((task) => !gone.has(task.id)),
      suggestions: view.value.suggestions.filter((task) => !gone.has(task.id)),
    };
    prepare.value = prepare.value.filter((entry) => !entry.taskId || !gone.has(entry.taskId));
    destinations.value = Object.fromEntries(
      Object.entries(destinations.value).filter(([id]) => !gone.has(id)),
    );
  }

  const dismiss = () => {
    open.value = false;
  };

  /** A versão rápida da manhã seguinte: só se ontem ficou aberto com algo a resolver e ainda não foi dispensada hoje. */
  async function checkLate(now: Date = new Date()) {
    lateOffer.value = false;
    if (!isMorning(now)) return;
    const yesterday = addDays(todayKey(), -1);
    try {
      if (wasClosedHere(yesterday) || window.localStorage.getItem(LATE_DISMISSED_KEY) === todayKey())
        return;
    } catch {
      return;
    }
    const tz = new Date().getTimezoneOffset();
    const { data, error } = await useApi(
      `/closing/${getUserId()}/day?date=${yesterday}&tzOffsetMinutes=${tz}`,
    ).get();
    if (error || !data) return;
    const found = data as ClosingView;
    if (found.closed) markClosedHere(yesterday);
    if (found.closed) return;
    if ((found.pending?.length ?? 0) > 0) {
      lateOffer.value = true;
      return;
    }
    const progress = await useApi(`/progress/suggestions?day=${yesterday}`).get();
    lateOffer.value = Array.isArray(progress.data) && progress.data.length > 0;
  }

  function dismissLate() {
    lateOffer.value = false;
    try {
      window.localStorage.setItem(LATE_DISMISSED_KEY, todayKey());
    } catch {
      // sem armazenamento: a oferta volta na próxima visita, sem prejuízo
    }
  }

  /**
   * Pede à IA micro-passos para a tarefa, com o contexto dela e o que a pessoa digitou. Os passos sugeridos entram no
   * fim do campo (sem apagar o que ela já escreveu) e continuam editáveis.
   */
  async function suggestSteps(task: ClosingTask): Promise<boolean> {
    if (suggestingId.value) return false;
    suggestingId.value = task.id;
    suggestNotice.value = { ...suggestNotice.value, [task.id]: '' };
    const existing = stepsFromText(steps.value[task.id] ?? '');
    const { data, error } = await useApi(`/closing/${getUserId()}/suggest-steps`).post({
      taskId: task.id,
      day: day.value,
      hint: hints.value[task.id]?.trim() || undefined,
      existingSteps: existing,
    });
    suggestingId.value = null;
    const ok = !error && data?.available === true && Array.isArray(data.steps) && data.steps.length > 0;
    if (!ok) {
      const reason = data?.available === false ? data.reason : 'ai-error';
      suggestNotice.value = {
        ...suggestNotice.value,
        [task.id]: SUGGEST_UNAVAILABLE[reason] ?? SUGGEST_UNAVAILABLE['ai-error']!,
      };
      return false;
    }
    steps.value = { ...steps.value, [task.id]: [...existing, ...(data.steps as string[])].join('\n') };
    return true;
  }

  return {
    open,
    day,
    late,
    view,
    loading,
    saving,
    failed,
    result,
    lateOffer,
    destinations,
    steps,
    hints,
    suggestingId,
    suggestNotice,
    suggestSteps,
    prepare,
    slotsLeft,
    destinationOf,
    setDestination,
    togglePrepare,
    show,
    refresh,
    close,
    dropTasks,
    dismiss,
    checkLate,
    dismissLate,
  };
}
