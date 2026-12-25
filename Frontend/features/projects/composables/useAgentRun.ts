// A execução do agente vista pela tela: inicia, acompanha por consulta a cada 2 s enquanto roda, mostra o que parou e
// por quê, e monta a aprovação a partir do que o usuário marcou. Nada vai ao projeto antes de aprovar.
import { computed, onScopeDispose, ref } from 'vue';
import { useAgentApi } from '~/composables/api/useAgentApi';
import { apiErrorMessage, toApiError } from '~/composables/api/http';
import {
  countLeaves,
  reviewBudget,
  reviewValidation,
  sumHours,
  type WBSBudgetValidation,
  type WBSNodeUI,
} from '~/features/projects/composables/planningTree';

export interface AgentStepState {
  id: string;
  status: 'pending' | 'running' | 'done' | 'skipped' | 'needs_attention' | 'failed';
  attempts: number;
  violations: string[];
  notes: string[];
  error?: string;
}

export type AgentRunStatus =
  | 'running'
  | 'ready'
  | 'needs_attention'
  | 'budget_exhausted'
  | 'failed'
  | 'interrupted'
  | 'approved'
  | 'discarded';

export interface AgentRisk {
  description: string;
  severity: string;
}

export interface AgentWave {
  waveNumber: number;
  startDate: string;
  endDate: string;
  hours: number;
  packages: string[];
}

export interface AgentJourney {
  totalPackages: number;
  links: { packagePath: string; packageName: string; item: string }[];
  orphans: string[];
  uncovered: string[];
}

/** O que cada etapa do agente deixou pronto; só existe o que já rodou. */
export interface AgentDraft {
  smart?: { summary?: string; weeklyHours?: number; deadline?: string };
  autonomousResearch?: { summary: string; cached?: boolean; sources?: AutonomousResearchSource[] };
  wbsThemeMap?: {
    themes?: { name: string; examFrequency?: number; weightPercent?: number; rationale?: string }[];
    milestones?: { order: number; name: string; outcome: string }[];
  };
  wbs?: { nodes?: WBSNodeUI[]; budgetValidation?: WBSBudgetValidation };
  journey?: AgentJourney;
  waves?: { waves?: AgentWave[] };
  balance?: { alerts?: string[] };
  pace?: {
    totalHours: number;
    weeklyHours: number;
    requiredWeeks: number;
    weeksAvailable?: number;
  };
  risks?: { risks?: AgentRisk[]; existing?: (AgentRisk & { status: string })[] };
  calibration?: {
    plannedHours: number;
    estimate: { optimisticHours: number; pessimisticHours: number };
  };
}

export interface AgentRun {
  id: string;
  projectId: string;
  status: AgentRunStatus;
  steps: AgentStepState[];
  draft: AgentDraft;
  applied: string[];
  spent: { calls: number; searches: number };
  limits: { maxCalls: number; maxSearches: number };
  createdAt?: string;
}

export interface AutonomousResearchSource {
  title: string;
  url: string;
  text?: string;
  error?: string;
  /** Uma das 3 a 5 principais */
  recommended?: boolean;
}

export interface DeepResearchStatus {
  available: boolean;
  model: string | null;
  estimatedUsd: number;
  remainingUsd: number;
  reason?: string;
}

export const AGENT_STEP_LABELS: Record<string, string> = {
  smart: '🎯 Objetivo SMART',
  autonomousResearch: '🔎 Pesquisa Autônoma',
  wbsThemeMap: '🧭 Mapa de temas',
  wbs: '🌳 WBS',
  journey: '🧭 Jornada',
  waves: '🌊 Ondas',
  balance: '⚖️ Equilíbrio da jornada',
  pace: '⏱️ Ritmo e prazo',
  risks: '⚠️ Riscos',
  calibration: '📏 Calibração das horas',
};

/** Frases do que o agente está fazendo em cada etapa: dão vida à espera e dizem o que acontece por trás. */
export const AGENT_STEP_FLAVOR: Record<string, string[]> = {
  smart: ['Lendo o pergaminho do seu objetivo…', 'Pesando prazo, esforço e horas por semana…'],
  autonomousResearch: [
    'Buscando pilares e guias de referência…',
    'Lendo as fontes para o caderno do projeto…',
  ],
  wbsThemeMap: [
    'Pesando os temas que mais aparecem nas provas…',
    'Organizando os marcos antes de distribuir as horas…',
  ],
  wbs: [
    'Esculpindo a árvore de pacotes de trabalho…',
    'Conferindo a regra 8/80 em cada pacote…',
    'Somando as horas contra o esforço da meta…',
  ],
  journey: ['Ligando cada pacote ao seu item da jornada…', 'Vendo se algum hábito ficou sem ninguém…'],
  balance: ['Pesando a jornada ao longo das ondas…'],
  waves: ['Traçando as ondas no calendário…', 'Distribuindo os pacotes entre as ondas…'],
  pace: ['Medindo o seu fôlego semanal…', 'Vendo se o prazo cabe no seu ritmo…'],
  risks: ['Consultando os presságios do caminho…', 'Procurando o que pode atrapalhar a jornada…'],
  calibration: [
    'Perguntando a viajantes que já fizeram esta jornada…',
    'Comparando as suas horas com as deles…',
  ],
};

/** O que cada etapa já produziu, em uma linha: aparece ao lado da etapa assim que ela termina. */
export function agentStepResult(stepId: string, draft: AgentDraft): string | null {
  switch (stepId) {
    case 'smart': {
      const out = draft?.smart;
      const parts = [
        out?.weeklyHours ? `${out.weeklyHours}h por semana` : '',
        out?.deadline ? `prazo ${new Date(out.deadline).toLocaleDateString('pt-BR')}` : '',
      ].filter(Boolean);
      return parts.join(' · ') || null;
    }
    case 'wbs': {
      const out = draft?.wbs;
      if (!out) return null;
      const nodes = out.nodes ?? [];
      return `${countLeaves(nodes)} pacotes · ${Math.round(sumHours(nodes))}h`;
    }
    case 'wbsThemeMap': {
      const out = draft?.wbsThemeMap;
      return out ? `${out.themes?.length ?? 0} tema(s) · ${out.milestones?.length ?? 0} marco(s)` : null;
    }
    case 'autonomousResearch': {
      const out = draft?.autonomousResearch;
      return out
        ? `${out.sources?.filter((source) => source.text).length ?? 0} fonte(s) indexáveis`
        : null;
    }
    case 'journey': {
      const out = draft?.journey;
      return out ? `${out.links?.length ?? 0} de ${out.totalPackages ?? 0} pacotes vinculados` : null;
    }
    case 'balance': {
      const out = draft?.balance;
      if (!out) return null;
      return out.alerts?.length ? `${out.alerts.length} alerta(s)` : 'sem alertas';
    }
    case 'waves':
      return draft?.waves ? `${draft.waves.waves?.length ?? 0} ondas` : null;
    case 'pace':
      return draft?.pace ? `${draft.pace.requiredWeeks} semanas no seu ritmo` : null;
    case 'risks': {
      const out = draft?.risks;
      if (!out) return null;
      const risks = out.risks ?? [];
      const high = risks.filter((r) => r.severity === 'alta').length;
      const known = out.existing?.length ?? 0;
      const found = `${risks.length} ${known ? 'novos' : 'riscos'}`;
      return `${found}${high ? ` (${high} alto${high > 1 ? 's' : ''})` : ''}${known ? ` · ${known} já registrados` : ''}`;
    }
    case 'calibration': {
      const estimate = draft?.calibration?.estimate;
      return estimate
        ? `${estimate.optimisticHours}h a ${estimate.pessimisticHours}h de quem já fez`
        : null;
    }
    default:
      return null;
  }
}

const POLL_MS = 2000;
/** Com o servidor fora do ar, a espera entre as tentativas dobra até este limite. */
const MAX_RETRY_MS = 15000;

export function useAgentRun(getProjectId: () => string | undefined, pollMs = POLL_MS) {
  const api = useAgentApi();
  const run = ref<AgentRun | null>(null);
  const busy = ref(false);
  const error = ref('');
  /** O servidor não respondeu à última consulta: a tela segue tentando e se acerta sozinha quando ele volta. */
  const offline = ref(false);
  const options = ref({
    useResearch: false,
    useAutonomousResearch: false,
    useDeepResearch: false,
    calibrate: false,
  });

  /** Se a Pesquisa Profunda cabe no gasto de hoje; null enquanto não se sabe */
  const deepStatus = ref<DeepResearchStatus | null>(null);

  // revisão: o que o usuário decide antes de aprovar
  const wbsNodes = ref<WBSNodeUI[]>([]);
  const wbsEdited = ref(false);
  const approveSmart = ref(true);
  const approveWbs = ref(true);
  const approveWaves = ref(true);
  const approveJourney = ref(true);
  const chosenRisks = ref<number[]>([]);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let retries = 0;
  let disposed = false;
  onScopeDispose(() => {
    disposed = true;
    stopPolling();
  });

  const status = computed(() => run.value?.status ?? null);
  const isRunning = computed(() => status.value === 'running');
  const isStopped = computed(() =>
    ['needs_attention', 'budget_exhausted', 'interrupted', 'failed'].includes(status.value ?? ''),
  );
  const isReady = computed(() => status.value === 'ready');
  const stoppedStep = computed(() =>
    run.value?.steps.find((s) => s.status === 'needs_attention' || s.status === 'failed'),
  );
  const budgetText = computed(() => {
    if (!run.value) return '';
    const { spent, limits } = run.value;
    return `${spent.calls} de ${limits.maxCalls} chamadas de IA · ${spent.searches} de ${limits.maxSearches} buscas`;
  });
  const progress = computed(() => {
    const steps = (run.value?.steps ?? []).filter((s) => s.status !== 'skipped');
    if (!steps.length) return 0;
    return Math.round((steps.filter((s) => s.status === 'done').length / steps.length) * 100);
  });

  const risks = computed<AgentRisk[]>(() => run.value?.draft.risks?.risks ?? []);
  const existingRisks = computed<{ description: string; severity: string; status: string }[]>(
    () => run.value?.draft.risks?.existing ?? [],
  );
  const waves = computed<AgentWave[]>(() => run.value?.draft.waves?.waves ?? []);
  const pace = computed(() => run.value?.draft.pace ?? null);
  const journey = computed(() => run.value?.draft.journey ?? null);
  const balanceAlerts = computed<string[]>(() => run.value?.draft.balance?.alerts ?? []);
  const calibration = computed(() => run.value?.draft.calibration ?? null);
  const autonomousResearch = computed(() => run.value?.draft.autonomousResearch ?? null);
  const selectedWebSources = ref<string[]>([]);

  /** Os avisos 8/80 e de orçamento acompanham a WBS como o usuário a deixou. */
  const wbsValidation = computed(() => reviewValidation(wbsNodes.value));
  const wbsBudget = computed<WBSBudgetValidation | null>(() => {
    const original = run.value?.draft.wbs?.budgetValidation as WBSBudgetValidation | undefined;
    return original ? reviewBudget(wbsNodes.value, original) : null;
  });
  const canApprove = computed(
    () =>
      isReady.value &&
      !busy.value &&
      !(approveWbs.value && wbsBudget.value?.overBudget) &&
      (approveSmart.value ||
        approveWbs.value ||
        approveWaves.value ||
        chosenRisks.value.length > 0 ||
        selectedWebSources.value.length > 0),
  );

  function stopPolling() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  /** Recebe a execução do servidor e prepara a revisão quando o rascunho fica pronto. */
  function adopt(next: AgentRun) {
    const becameReady = next.status === 'ready' && run.value?.status !== 'ready';
    run.value = next;
    offline.value = false;
    retries = 0;
    if (becameReady) {
      wbsNodes.value = structuredClone(next.draft.wbs?.nodes ?? []);
      wbsEdited.value = false;
      approveSmart.value = Boolean(next.draft.smart);
      approveWbs.value = Boolean(next.draft.wbs);
      approveWaves.value = Boolean(next.draft.waves);
      approveJourney.value = Boolean(next.draft.journey?.links?.length);
      chosenRisks.value = (next.draft.risks?.risks ?? []).map((_: unknown, i: number) => i);
    }
    if (next.status === 'running') schedule();
    else stopPolling();
  }

  function schedule(delayMs = pollMs) {
    stopPolling();
    if (disposed) return;
    timer = setTimeout(() => void refresh(), delayMs);
  }

  async function refresh() {
    const id = getProjectId();
    if (!id || !run.value) return;
    const runId = run.value.id;
    try {
      const next = await api.get<AgentRun>(id, runId);
      // descartada (ou trocada) enquanto a resposta vinha: não volta para a tela
      if (run.value?.id === runId) adopt(next);
    } catch (e) {
      if (run.value?.id !== runId) return;
      const { status } = toApiError(e);
      // sem resposta (0) ou erro do servidor: ele pode estar reiniciando. A execução está guardada lá, então insiste.
      if (status === 0 || status >= 500) {
        offline.value = true;
        retries += 1;
        schedule(Math.min(MAX_RETRY_MS, pollMs * 2 ** retries));
        return;
      }
      offline.value = false;
      error.value = apiErrorMessage(e, 'Não foi possível acompanhar a execução do agente.');
      stopPolling();
    }
  }

  async function guarded(task: () => Promise<void>, fallback: string): Promise<boolean> {
    busy.value = true;
    error.value = '';
    try {
      await task();
      return true;
    } catch (e) {
      error.value = apiErrorMessage(e, fallback);
      return false;
    } finally {
      busy.value = false;
    }
  }

  /** Ao abrir a tela: retoma a execução que ficou em aberto no servidor (a aba pode ter sido fechada no meio). */
  async function loadOpen() {
    const id = getProjectId();
    if (!id) return;
    try {
      const open = await api.open<AgentRun>(id);
      if (open) adopt(open);
    } catch {
      // sem execução em aberto (ou servidor fora): a tela começa do zero
    }
  }

  /** Pergunta ao servidor se dá para usar a Pesquisa Profunda; sem resposta, a opção fica desligada. */
  async function loadDeepStatus() {
    const id = getProjectId();
    if (!id) return;
    try {
      deepStatus.value = await api.deepResearch<DeepResearchStatus>(id);
    } catch {
      deepStatus.value = null;
    }
    if (!deepStatus.value?.available) options.value.useDeepResearch = false;
  }

  async function start(answers?: string[]) {
    const id = getProjectId();
    if (!id) return false;
    return guarded(async () => {
      adopt(
        await api.start<AgentRun>(id, {
          ...(answers?.length ? { answers } : {}),
          useResearch: options.value.useResearch,
          useAutonomousResearch: options.value.useAutonomousResearch,
          useDeepResearch: options.value.useAutonomousResearch && options.value.useDeepResearch,
          calibrate: options.value.calibrate,
        }),
      );
    }, 'Não foi possível iniciar o agente.');
  }

  /** `accept`: segue assim mesmo com a etapa que reprovou, em vez de tentar de novo. */
  async function resume(accept = false) {
    const id = getProjectId();
    if (!id || !run.value) return false;
    return guarded(
      async () => adopt(await api.resume<AgentRun>(id, run.value!.id, accept)),
      'Não foi possível continuar.',
    );
  }

  async function discard() {
    const id = getProjectId();
    if (!id || !run.value) return true;
    const ok = await guarded(async () => {
      await api.discard(id, run.value!.id);
      reset();
    }, 'Não foi possível descartar.');
    return ok;
  }

  function editWbs(next: WBSNodeUI[]) {
    wbsNodes.value = next;
    wbsEdited.value = true;
  }

  function toggleRisk(index: number) {
    chosenRisks.value = chosenRisks.value.includes(index)
      ? chosenRisks.value.filter((i) => i !== index)
      : [...chosenRisks.value, index].sort((a, b) => a - b);
  }

  function toggleWebSource(url: string) {
    selectedWebSources.value = selectedWebSources.value.includes(url)
      ? selectedWebSources.value.filter((candidate) => candidate !== url)
      : [...selectedWebSources.value, url];
  }

  /** Grava só o que o usuário marcou. Devolve true quando o servidor aprovou. */
  async function approve() {
    const id = getProjectId();
    if (!id || !run.value || !canApprove.value) return false;
    return guarded(async () => {
      const body: Record<string, unknown> = {
        smart: approveSmart.value,
        wbs: approveWbs.value,
        waves: approveWaves.value,
        risks: chosenRisks.value,
      };
      if (selectedWebSources.value.length) body.webSources = selectedWebSources.value;
      // os vínculos apontam para a WBS desta execução: sem ela não há o que gravar
      if (journey.value) body.journey = approveWbs.value && approveJourney.value;
      if (approveWbs.value && wbsEdited.value) body.wbsNodes = wbsNodes.value;
      adopt(await api.approve<AgentRun>(id, run.value!.id, body));
    }, 'Não foi possível aprovar o plano.');
  }

  function reset() {
    stopPolling();
    run.value = null;
    offline.value = false;
    retries = 0;
    error.value = '';
    wbsNodes.value = [];
    wbsEdited.value = false;
    selectedWebSources.value = [];
  }

  return {
    run,
    busy,
    error,
    offline,
    options,
    deepStatus,
    loadDeepStatus,
    status,
    isRunning,
    isStopped,
    isReady,
    stoppedStep,
    budgetText,
    progress,
    risks,
    existingRisks,
    waves,
    pace,
    journey,
    balanceAlerts,
    approveJourney,
    calibration,
    autonomousResearch,
    wbsNodes,
    wbsValidation,
    wbsBudget,
    approveSmart,
    approveWbs,
    approveWaves,
    chosenRisks,
    selectedWebSources,
    canApprove,
    loadOpen,
    start,
    resume,
    discard,
    approve,
    editWbs,
    toggleRisk,
    toggleWebSource,
    reset,
  };
}
