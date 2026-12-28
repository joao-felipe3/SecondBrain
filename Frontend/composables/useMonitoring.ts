import { getActivePinia } from 'pinia';
import { computed, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import type { SourceLockView } from '~/composables/useSourceLock';
import { useSettings, type EmaQuestionKey, type Settings } from '~/composables/useSettings';
import { getUserId } from '~/composables/utils/userId';
import { useWellbeingStore } from '~/stores/wellbeing';

export type PrivacyMatchType = 'domain' | 'app' | 'keyword';
export type SignalClassification = 'productive' | 'neutral' | 'distracted';

export interface MonitoringPrivacyRuleView {
  _id: string;
  pattern: string;
  matchType: PrivacyMatchType;
  recordSignal: boolean;
  allowAi: boolean;
  forcedLabel: SignalClassification | null;
}

export interface ContextSignalView {
  _id: string;
  source: 'manual' | 'app' | 'os-guardian';
  sanitizedText: string;
  extractedHost: string | null;
  appOrSite: string | null;
  classification: SignalClassification;
  confidence: number;
  rationale: string;
  classificationSource: 'privacy-rule' | 'ai' | 'heuristic' | 'user-corrected' | 'guardian';
  allowAiSnapshot: boolean;
  /** Só nos sinais do Guardião (Fase 13). */
  dopamineCategory?: DopamineCategoryId | null;
  durationSeconds?: number | null;
  dayKey: string;
  occurredAt: string;
}

/** Fontes de dopamina do Guardião (Fase 13), na ordem da tela. */
export const DOPAMINE_CATEGORY_LABELS = {
  social: 'Redes sociais',
  'short-video': 'Vídeo curto',
  games: 'Jogos',
  news: 'Notícias',
  shopping: 'Compras',
} as const;
export type DopamineCategoryId = keyof typeof DOPAMINE_CATEGORY_LABELS;
export type DopamineMatchType = 'domain' | 'app' | 'title';

export interface DopamineSourceView {
  matchType: DopamineMatchType;
  pattern: string;
}

export interface DopamineCategoryView {
  id: DopamineCategoryId;
  enabled: boolean;
  sources: DopamineSourceView[];
  dailyQuotaMinutes: number | null;
}

/** Quando o Guardião pode intervir; fora disso ele só conta o tempo. */
export interface GuardianSchedule {
  mode: 'routine' | 'custom' | 'always';
  daysOfWeek: number[];
  startMinute: number;
  endMinute: number;
}

/** Como agir com um programa da lista no bloqueio duro (Fase 13, itens 13 e 15). */
export type ContractAppAction = 'minimize' | 'close';

/** Cobrir as fontes enquanto o cronômetro roda. */
export interface GuardianSoftBlock {
  focus: boolean;
  breaks: boolean;
}

/** Escalada no dia (Fase 13, item 15; ADR-019): desligada por padrão. */
export interface GuardianEscalationConfig {
  enabled: boolean;
  appAction: ContractAppAction;
}

export interface GuardianEscalationState extends GuardianEscalationConfig {
  day: string;
  hits: Partial<Record<DopamineCategoryId, number>>;
  releasedToday: boolean;
}

export interface GuardianConfigView {
  softBlock: GuardianSoftBlock;
  escalation?: GuardianEscalationConfig;
  schedule: GuardianSchedule;
  categories: DopamineCategoryView[];
  studyChannels: string[];
  shareDetails: boolean;
}

export interface GuardianConfigPatch {
  softBlock?: Partial<GuardianSoftBlock>;
  escalation?: Partial<GuardianEscalationConfig>;
  schedule?: Pick<GuardianSchedule, 'mode'> & Partial<GuardianSchedule>;
  studyChannels?: string[];
  shareDetails?: boolean;
  categories?: Array<Pick<DopamineCategoryView, 'id'> & Partial<DopamineCategoryView>>;
}

export type IfThenTriggerType =
  | 'task-postponed'
  | 'time-of-day'
  | 'distraction-streak'
  | 'low-checkin'
  | 'focus-interrupted'
  | 'dopamine-source'
  | 'dopamine-quota';

export type IfThenActionType =
  | 'suggest-5min-sprint'
  | 'gentle-nudge'
  | 'quick-checkin'
  | 'resume-mission'
  | 'suggest-decompose'
  | 'suggest-upkeep'
  | 'suggest-small-wins'
  | 'custom-message'
  | 'show-intention'
  | 'soft-block';

/** Gatilhos e ações das intervenções: os das regras e os do Guardião (Fase 13) e dos vitais (Fase 14). ADR-023. */
export type InterventionTriggerType =
  IfThenTriggerType | 'focus-contract' | 'vital-critical' | 'ultradian-break';

export type InterventionActionType =
  IfThenActionType | 'hard-block' | 'contract-event' | 'suggest-break' | 'suggest-recovery';

export interface IfThenRuleView {
  _id: string;
  name: string;
  trigger: {
    type: IfThenTriggerType;
    minPostpones?: number;
    hhmm?: string;
    minStreak?: number;
    maxRating?: number;
    category?: DopamineCategoryId;
    quotaPercent?: number;
  };
  action: {
    type: IfThenActionType;
    message: string;
    sprintMinutes?: number;
  };
  cooldownMinutes: number;
  enabled: boolean;
}

/** Rascunho montado a partir de uma frase; só vira regra quando a pessoa confirma. */
export interface RuleDraftView extends Pick<IfThenRuleView, 'name' | 'trigger' | 'action'> {
  warnings: string[];
  source: 'local' | 'ai';
}

export interface InterventionLogView {
  _id: string;
  /** Ausente nas intervenções gravadas antes da ADR-023. */
  origin?: 'app' | 'os-guardian' | 'vitals';
  /** A regra Se-Então da pessoa que gerou o aviso; vazio nos automáticos. */
  ruleId?: string | null;
  triggerType: InterventionTriggerType;
  actionType: InterventionActionType;
  title: string;
  message: string;
  suggestedTaskId: string | null;
  suggestedTaskName: string | null;
  sprintMinutes: number;
  status: 'pending' | 'snoozed' | 'dismissed' | 'accepted' | 'bypassed';
  activeCombatWarning: boolean;
  occurredAt: string;
}

export interface EmaDayPartView {
  dayPart: 'morning' | 'afternoon' | 'evening' | 'night';
  checkinsCount: number;
  avgEnergy: number | null;
  avgMood: number | null;
  avgAnxiety: number | null;
  avgClarity: number | null;
  focusCompletionRate: number | null;
  deepMinutes: number;
  distractionRate: number | null;
}

export interface EmaSummaryView {
  sampleCount: number;
  minSamplesRequired: number;
  sufficientSample: boolean;
  averagesByDimension: Record<EmaQuestionKey, number | null>;
  byDayPart: EmaDayPartView[];
  insights: string[];
}

const signals = ref<ContextSignalView[]>([]);
const rules = ref<MonitoringPrivacyRuleView[]>([]);
const ifThenRules = ref<IfThenRuleView[]>([]);
const interventions = ref<InterventionLogView[]>([]);
/** Os avisos à espera de resposta, para quem só lê. */
export const pendingInterventions = computed(() => interventions.value);
const emaSummary = ref<EmaSummaryView | null>(null);
const guardian = ref<GuardianConfigView | null>(null);
/** Segundos de hoje por categoria; `null` enquanto ninguém pediu. */
const guardianUsage = ref<Partial<Record<DopamineCategoryId, number>> | null>(null);
/** Estado de hoje da escalada no dia (Fase 13, item 15). */
const guardianEscalation = ref<GuardianEscalationState | null>(null);
const loaded = ref(false);
/** Os cartões já foram pedidos: eles aparecem em qualquer sala, mesmo com a torre nunca aberta. */
let cardsLoaded = false;
const rulesLoaded = ref(false);
const promptDue = ref(false);
const lastPromptAt = ref(0);

/** Os assuntos da Torre de Vigília (ADR-038). */
export type MonitoringTopic = 'sources' | 'schedule' | 'lock' | 'contract' | 'ifthen' | 'signals';

const busy = ref(false);
const drawerOpen = ref(false);
/** Nulo: ninguém escolheu ainda. No computador vale o primeiro assunto; no celular, a lista. */
const drawerTopic = ref<MonitoringTopic | null>(null);

export function resetMonitoringState() {
  signals.value = [];
  rules.value = [];
  ifThenRules.value = [];
  interventions.value = [];
  emaSummary.value = null;
  guardian.value = null;
  guardianUsage.value = null;
  guardianEscalation.value = null;
  loaded.value = false;
  cardsLoaded = false;
  rulesLoaded.value = false;
  promptDue.value = false;
  lastPromptAt.value = 0;
  busy.value = false;
  drawerOpen.value = false;
  drawerTopic.value = null;
}

export interface RoutineSleepBlock {
  kind?: string;
  daysOfWeek: number[];
  startMinute: number;
  durationMinutes: number;
}

const routineSleepBlocks = ref<RoutineSleepBlock[]>([]);
let routineSleepLoaded = false;

export function isClientInQuietHours(
  now: Date,
  s: Pick<Settings, 'quietHoursStart' | 'quietHoursEnd'> & {
    quietHoursUseRoutineSleep?: boolean;
  },
  sleepBlocks: RoutineSleepBlock[] = routineSleepBlocks.value,
): boolean {
  if (s.quietHoursUseRoutineSleep !== false && sleepBlocks.length > 0) {
    const minuteOfDay = now.getHours() * 60 + now.getMinutes();
    const dayOfWeek = now.getDay();
    const prevDayOfWeek = (dayOfWeek + 6) % 7;
    for (const block of sleepBlocks) {
      const start = Number(block.startMinute) || 0;
      const dur = Math.max(0, Number(block.durationMinutes) || 0);
      const end = start + dur;
      if (block.daysOfWeek?.includes(dayOfWeek)) {
        if (end <= 1440 && minuteOfDay >= start && minuteOfDay < end) return true;
        if (end > 1440 && minuteOfDay >= start) return true;
      }
      if (end > 1440 && block.daysOfWeek?.includes(prevDayOfWeek)) {
        if (minuteOfDay < end - 1440) return true;
      }
    }
    return false;
  }

  const start = ((Number(s.quietHoursStart) % 1440) + 1440) % 1440;
  const end = ((Number(s.quietHoursEnd) % 1440) + 1440) % 1440;
  if (start === end) return false;
  const minuteOfDay = now.getHours() * 60 + now.getMinutes();
  if (start < end) return minuteOfDay >= start && minuteOfDay < end;
  return minuteOfDay >= start || minuteOfDay < end;
}

export function refreshMonitoringIfLoaded() {
  if (!loaded.value && !cardsLoaded) return;
  const m = useMonitoring();
  void m.loadInterventions();
  if (!loaded.value) return;
  void m.loadSignals();
  if (guardianUsage.value) void m.loadGuardianUsage();
}

export function useMonitoring() {
  const { get, post, patch, remove } = useApiFetch();
  const { effective, fetchSettings } = useSettings();

  const isEnabled = computed(() => effective.value.monitoringEnabled === true);
  const isPaused = computed(() => effective.value.monitoringPaused === true);

  /** O Guardião já vê o app e o site em uso: enquanto ele observa, não há o que perguntar. Na dúvida, pergunta. */
  async function isGuardianWatching(): Promise<boolean> {
    try {
      const view = await get<Pick<SourceLockView, 'guardian'>>(
        `/monitoring/${encodeURIComponent(getUserId())}/guardian/lock`,
      );
      return view?.guardian?.connected === true && !view.guardian.paused;
    } catch {
      return false;
    }
  }

  async function checkPromptDue(nowMs = Date.now()): Promise<boolean> {
    const s = effective.value;
    if (!s.monitoringEnabled || s.monitoringPaused || s.silenceNotifications) {
      promptDue.value = false;
      return false;
    }
    if (s.quietHoursUseRoutineSleep !== false && !routineSleepLoaded) {
      routineSleepLoaded = true;
      void get<RoutineSleepBlock[]>(`/routine/${encodeURIComponent(getUserId())}`)
        .then((blocks) => {
          if (Array.isArray(blocks)) {
            routineSleepBlocks.value = blocks.filter((b) => b.kind === 'sleep');
          }
        })
        .catch(() => undefined);
    }
    if (isClientInQuietHours(new Date(nowMs), s)) {
      promptDue.value = false;
      return false;
    }
    const intervalMs = Math.max(5, Number(s.monitoringIntervalMinutes || 30)) * 60_000;
    if (lastPromptAt.value === 0) {
      lastPromptAt.value = nowMs;
      return false;
    }
    if (!promptDue.value && nowMs - lastPromptAt.value >= intervalMs) {
      if (await isGuardianWatching()) {
        dismissPrompt(nowMs);
        return false;
      }
      promptDue.value = isEnabled.value && !isPaused.value;
    }
    return promptDue.value;
  }

  /** Abre a pergunta da Vigília, com o check-in, na hora em que a pessoa pede. */
  function askNow() {
    promptDue.value = true;
  }

  function dismissPrompt(nowMs = Date.now()) {
    promptDue.value = false;
    lastPromptAt.value = nowMs;
  }

  async function loadSignals(limit = 30) {
    try {
      const userId = encodeURIComponent(getUserId());
      const res = await get<ContextSignalView[]>(`/monitoring/${userId}/signals?limit=${limit}`);
      signals.value = Array.isArray(res) ? res : [];
      loaded.value = true;
    } catch {
      // sem servidor em testes unitários
    }
  }

  async function loadRules() {
    try {
      const userId = encodeURIComponent(getUserId());
      const res = await get<MonitoringPrivacyRuleView[]>(`/monitoring/${userId}/privacy-rules`);
      rules.value = Array.isArray(res) ? res : [];
      rulesLoaded.value = true;
    } catch {
      // sem servidor em testes unitários
    }
  }

  async function submitSignal(input: {
    text: string;
    appOrSite?: string;
    activeTaskId?: string | null;
  }) {
    const cleanText = input.text.trim();
    if (!cleanText) return null;
    busy.value = true;
    try {
      const userId = encodeURIComponent(getUserId());
      const res = await post<{ recorded: boolean; reason?: string; signal?: ContextSignalView }>(
        `/monitoring/${userId}/signals`,
        {
          text: cleanText,
          source: 'manual',
          ...(input.appOrSite?.trim() ? { appOrSite: input.appOrSite.trim() } : {}),
          ...(input.activeTaskId ? { activeTaskId: input.activeTaskId } : {}),
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        },
      );
      dismissPrompt();
      if (res?.recorded && res.signal) {
        signals.value = [res.signal, ...signals.value].slice(0, 50);
        if (res.signal.classification === 'distracted') {
          void loadInterventions();
        }
      }
      return res;
    } finally {
      busy.value = false;
    }
  }

  async function togglePause(paused?: boolean) {
    const userId = encodeURIComponent(getUserId());
    const res = await post<{ monitoringPaused: boolean }>(`/monitoring/${userId}/toggle-pause`, {
      ...(typeof paused === 'boolean' ? { paused } : {}),
    });
    if (res?.monitoringPaused) promptDue.value = false;
    await fetchSettings(getUserId()).catch(() => undefined);
    return res;
  }

  async function savePrivacyRule(payload: {
    pattern: string;
    matchType: PrivacyMatchType;
    recordSignal: boolean;
    allowAi: boolean;
    forcedLabel?: SignalClassification | null;
  }) {
    const userId = encodeURIComponent(getUserId());
    const saved = await post<MonitoringPrivacyRuleView>(`/monitoring/${userId}/privacy-rules`, payload);
    if (saved?._id) {
      const idx = rules.value.findIndex((r) => r.pattern === saved.pattern);
      if (idx >= 0) rules.value.splice(idx, 1, saved);
      else rules.value = [saved, ...rules.value];
    }
    return saved;
  }

  async function removePrivacyRule(ruleId: string) {
    const userId = encodeURIComponent(getUserId());
    await remove(`/monitoring/${userId}/privacy-rules/${encodeURIComponent(ruleId)}`);
    rules.value = rules.value.filter((r) => r._id !== ruleId);
  }

  /** Abre a Torre de Vigília. Quem carrega o que ela mostra é a própria Torre, ao abrir. */
  function openDrawer(topic: MonitoringTopic | null = null) {
    drawerTopic.value = topic;
    drawerOpen.value = true;
  }

  function closeDrawer() {
    drawerOpen.value = false;
  }

  async function submitFeedback(
    signalId: string,
    payload: {
      classification: SignalClassification;
      note?: string;
      createRule?: boolean;
      rulePattern?: string;
      matchType?: PrivacyMatchType;
      allowAi?: boolean;
    },
  ) {
    const userId = encodeURIComponent(getUserId());
    const res = await patch<{
      signal: ContextSignalView;
      createdRule?: MonitoringPrivacyRuleView | null;
    }>(`/monitoring/${userId}/signals/${encodeURIComponent(signalId)}/feedback`, payload);
    if (res?.signal?._id) {
      const idx = signals.value.findIndex((s) => s._id === res.signal._id);
      if (idx >= 0) signals.value.splice(idx, 1, res.signal);
      else signals.value = [res.signal, ...signals.value];
    }
    if (res?.createdRule?._id) {
      const idx = rules.value.findIndex((r) => r.pattern === res.createdRule!.pattern);
      if (idx >= 0) rules.value.splice(idx, 1, res.createdRule);
      else rules.value = [res.createdRule, ...rules.value];
    }
    return res;
  }

  async function loadIfThenRules() {
    try {
      const userId = encodeURIComponent(getUserId());
      const res = await get<IfThenRuleView[]>(`/monitoring/${userId}/if-then-rules`);
      ifThenRules.value = Array.isArray(res) ? res : [];
    } catch {
      // sem servidor em testes unitários
    }
  }

  async function loadGuardian() {
    try {
      const userId = encodeURIComponent(getUserId());
      const res = await get<GuardianConfigView>(`/monitoring/${userId}/guardian`);
      if (Array.isArray(res?.categories)) guardian.value = res;
    } catch {
      // sem servidor em testes unitários
    }
  }

  async function loadGuardianUsage() {
    try {
      const url = `/monitoring/${encodeURIComponent(getUserId())}/guardian/usage`;
      const tz = new Date().getTimezoneOffset();
      const res = await get<{ usage?: Partial<Record<DopamineCategoryId, number>> }>(
        `${url}?tzOffsetMinutes=${tz}`,
      );
      if (res?.usage) guardianUsage.value = res.usage;
    } catch {
      // sem o contador, a tela mostra só a cota
    }
  }

  async function loadGuardianEscalation() {
    try {
      const url = `/monitoring/${encodeURIComponent(getUserId())}/guardian/escalation`;
      const tz = new Date().getTimezoneOffset();
      const res = await get<GuardianEscalationState>(`${url}?tzOffsetMinutes=${tz}`);
      if (res && typeof res.enabled === 'boolean') guardianEscalation.value = res;
    } catch {
      // sem o resumo de hoje, a configuração ainda funciona
    }
  }

  async function releaseGuardianEscalation(reason = '') {
    const url = `/monitoring/${encodeURIComponent(getUserId())}/guardian/escalation/emergency`;
    const tzOffsetMinutes = new Date().getTimezoneOffset();
    const body = { tzOffsetMinutes, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    const res = await post<GuardianEscalationState>(url, body);
    if (res && typeof res.enabled === 'boolean') guardianEscalation.value = res;
    return res;
  }

  async function updateGuardian(payload: GuardianConfigPatch) {
    const userId = encodeURIComponent(getUserId());
    guardian.value = await patch<GuardianConfigView>(`/monitoring/${userId}/guardian`, payload);
    if (payload.escalation && guardian.value?.escalation && guardianEscalation.value) {
      guardianEscalation.value = { ...guardianEscalation.value, ...guardian.value.escalation };
    }
  }

  /** Lê uma frase e devolve a regra montada, sem salvar. */
  function draftIfThenRule(text: string) {
    const userId = encodeURIComponent(getUserId());
    return post<RuleDraftView>(`/monitoring/${userId}/if-then-rules/draft`, { text });
  }

  async function createIfThenRule(payload: {
    name: string;
    trigger: IfThenRuleView['trigger'];
    action: IfThenRuleView['action'];
    cooldownMinutes?: number;
  }) {
    const userId = encodeURIComponent(getUserId());
    const created = await post<IfThenRuleView>(`/monitoring/${userId}/if-then-rules`, payload);
    if (created?._id) ifThenRules.value = [created, ...ifThenRules.value];
    return created;
  }

  async function toggleIfThenRule(ruleId: string, enabled: boolean) {
    const userId = encodeURIComponent(getUserId());
    const updated = await patch<IfThenRuleView>(
      `/monitoring/${userId}/if-then-rules/${encodeURIComponent(ruleId)}`,
      { enabled },
    );
    if (updated?._id) {
      const idx = ifThenRules.value.findIndex((r) => r._id === updated._id);
      if (idx >= 0) ifThenRules.value.splice(idx, 1, updated);
    }
    return updated;
  }

  async function removeIfThenRule(ruleId: string) {
    const userId = encodeURIComponent(getUserId());
    await remove(`/monitoring/${userId}/if-then-rules/${encodeURIComponent(ruleId)}`);
    ifThenRules.value = ifThenRules.value.filter((r) => r._id !== ruleId);
  }

  async function loadInterventions() {
    try {
      const userId = encodeURIComponent(getUserId());
      const res = await get<InterventionLogView[]>(`/monitoring/${userId}/interventions`);
      interventions.value = Array.isArray(res) ? res : [];
      cardsLoaded = true;
    } catch {
      // sem servidor em testes unitários
    }
  }

  async function snoozeIntervention(interventionId: string, minutes = 60) {
    const userId = encodeURIComponent(getUserId());
    await post(`/monitoring/${userId}/interventions/${encodeURIComponent(interventionId)}/snooze`, {
      minutes,
    });
    interventions.value = interventions.value.filter((i) => i._id !== interventionId);
  }

  async function dismissIntervention(interventionId: string) {
    const userId = encodeURIComponent(getUserId());
    await post(`/monitoring/${userId}/interventions/${encodeURIComponent(interventionId)}/dismiss`, {});
    interventions.value = interventions.value.filter((i) => i._id !== interventionId);
  }

  async function acceptIntervention(interventionId: string) {
    const userId = encodeURIComponent(getUserId());
    await post(`/monitoring/${userId}/interventions/${encodeURIComponent(interventionId)}/accept`, {});
    interventions.value = interventions.value.filter((i) => i._id !== interventionId);
  }

  async function submitEma(answers: Partial<Record<EmaQuestionKey, number>>) {
    const userId = encodeURIComponent(getUserId());
    const saved = await post(`/monitoring/${userId}/ema`, {
      answers,
      tzOffsetMinutes: new Date().getTimezoneOffset(),
    });
    if (typeof answers.energy === 'number') {
      if (getActivePinia()) {
        useWellbeingStore().log({
          energy: Math.max(0, Math.min(100, Math.round((answers.energy - 1) * 25))),
          energySource: 'manual',
        });
      }
      scheduleCharacterRefresh(0);
    }
    void loadEmaSummary();
    void loadInterventions();
    return saved;
  }

  async function loadEmaSummary(days = 30) {
    try {
      const userId = encodeURIComponent(getUserId());
      const tz = new Date().getTimezoneOffset();
      const res = await get<EmaSummaryView>(
        `/monitoring/${userId}/ema/summary?days=${days}&tzOffsetMinutes=${tz}`,
      );
      if (res && typeof res.sampleCount === 'number') {
        emaSummary.value = res;
      }
    } catch {
      // sem servidor em testes unitários
    }
  }

  return {
    signals,
    rules,
    ifThenRules,
    interventions,
    emaSummary,
    guardian,
    guardianUsage,
    guardianEscalation,
    loaded,
    rulesLoaded,
    promptDue,
    lastPromptAt,
    busy,
    drawerOpen,
    drawerTopic,
    isEnabled,
    isPaused,
    checkPromptDue,
    askNow,
    dismissPrompt,
    loadSignals,
    loadRules,
    submitSignal,
    togglePause,
    savePrivacyRule,
    removePrivacyRule,
    openDrawer,
    closeDrawer,
    submitFeedback,
    loadGuardian,
    loadGuardianUsage,
    loadGuardianEscalation,
    releaseGuardianEscalation,
    updateGuardian,
    draftIfThenRule,
    loadIfThenRules,
    createIfThenRule,
    toggleIfThenRule,
    removeIfThenRule,
    loadInterventions,
    snoozeIntervention,
    dismissIntervention,
    acceptIntervention,
    submitEma,
    loadEmaSummary,
  };
}
