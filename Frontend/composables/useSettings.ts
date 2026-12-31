// Configurações do usuário (`/settings/:userId`). O estado é único para o app inteiro: quem chama `useSettings()`
// vê o mesmo objeto, e `ensureSettings()` busca uma vez só. Os padrões espelham `Backend/src/settings/settings.defaults.ts`.
import { computed, ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';
import type { SavedView } from './utils/savedViews';

export type AnchorNotices = 'off' | 'with-tasks' | 'all';

export interface Settings {
  silenceNotifications: boolean;
  soundEnabled: boolean;
  notificationTimeBeforeDueMinutes: number;
  /** Máximo de tarefas em "Em Andamento"; 0 desliga o limite. */
  wipLimit: number;
  pomodoroFocusMin: number;
  pomodoroShortBreakMin: number;
  pomodoroLongBreakMin: number;
  /** Minutos sem atividade antes de sugerir a retomada. */
  idleMinutes: number;
  /** Minutos de trabalho que cabem num dia. */
  dailyCapacityMinutes: number;
  /** Hora (0 a 23) a partir da qual o lembrete de prazo aparece. */
  deadlineReminderHour: number;
  /** Hora em que o app aberto lembra de encerrar o dia (ritual do `/day`). */
  shutdownHour: number;
  notifyShutdown: boolean;
  /** O fim do foco e da pausa, com o app fechado e nos outros aparelhos. */
  notifySessionEnd: boolean;
  /** Quais âncoras avisam no celular quando começam. */
  notifyAnchors: AnchorNotices;
  notifyKitchen: boolean;
  /** Os avisos da Vigília e do Guardião, com o app fechado e nos outros aparelhos. */
  notifyVigil: boolean;
  /** 0 = no dia do prazo; 1 = na véspera. */
  deadlineReminderLeadDays: number;
  /** Quanto cada fator pesa no plano do dia, em % (100 = padrão; 0 ignora o fator). */
  planWeightDeadline: number;
  planWeightPriority: number;
  planWeightWave: number;
  planWeightDependencies: number;
  /** A lista "Hoje" mostra só as 7 mais importantes ("mais N" guarda o resto). */
  minimalToday: boolean;
  /** O botão "Explicar com IA" do Plano do dia. */
  dayPlanAiEnabled: boolean;
  notifyDeadline: boolean;
  notifyIdle: boolean;
  /** Data ISO da última revisão semanal. */
  lastWeeklyReviewAt: string | null;
  /** Visões salvas do mural (as de fábrica ficam no cliente). */
  savedViews: SavedView[];
  // Fase 6: gamificação (espelha Backend/src/settings/settings.defaults.ts)
  gamificationEnabled: boolean;
  /** Pausado: nada é ganho nem perdido; os dados ficam. */
  gamificationPaused: boolean;
  /** Penalidades leves (o HP cai devagar depois da graça). */
  penaltiesEnabled: boolean;
  /** Modo Gentil: zera as perdas sem apagar o histórico. */
  gentleMode: boolean;
  hpGraceHours: number;
  hpLossPerDay: number;
  /** Bônus surpresa: 'off' (padrão), 'light', 'medium' ou 'high'. */
  variableRewardsTier: VariableRewardTier;
  /** Prêmio sorteado ao concluir missão difícil, de marco ou de prevenção. */
  lootDropsEnabled: boolean;
  streakFreezesPerMonth: number;
  /** Pesos da recompensa em % (100 = padrão). */
  rewardWeightEffort: number;
  rewardWeightFocus: number;
  /** Bônus do trabalho profundo em % (0 desliga). */
  deepFocusBonus: number;
  /** Aviso "isso está virando ruído" com sugestão de tarefa profunda (opt-in). */
  noiseWarnings: boolean;
  /** Fase 9: Durabilidade desligada por padrão, separada da Vida. */
  durabilityEnabled: boolean;
  deepMissionMinDifficulty: number;
  deepMissionMinPomodoros: number;
  /** Fase 14: modos do dia, XP de descanso e interações entre vitais. */
  dayModesEnabled: boolean;
  dayBerserkMargin: number;
  daySurvivalMargin: number;
  daySurvivalFloor: number;
  restedXpEnabled: boolean;
  vitalInteractionsEnabled: boolean;
  longFocusMinutes: number;
  vitalAlertsEnabled: boolean;
  rpePromptEnabled: boolean;
  /** Fase 15B: a conversa curta no "Encerrar o dia". */
  debriefEnabled: boolean;
  ultradianBreakEnabled: boolean;
  /** Minutos de foco até sugerir a pausa; 0 usa o ritmo aprendido. */
  ultradianBreakMinutes: number;
  pushNotificationsEnabled: boolean;
  /** Fase 17: avisos e telas do Guardião sem o texto de missões e regras. */
  privateMode: boolean;
  quietHoursUseRoutineSleep: boolean;
  quietHoursStart: number;
  quietHoursEnd: number;
  rogueliteEnabled: boolean;
  monitoringEnabled: boolean;
  monitoringPaused: boolean;
  monitoringIntervalMinutes: number;
  monitoringAiMaxPerDay: number;
  distractionStreakThreshold: number;
  emaEnabled: boolean;
  emaQuestions: EmaQuestionKey[];
  /** Fase 12: Arquitetura Cognitiva e autonomia de fluxo. */
  cognitiveVisibleLimit: number;
  chunkingThreshold: number;
  enabledModules: EnabledModulesMap;
  /** Fase 15A: de onde o app pode deduzir progresso. */
  progressSources: ProgressSourcesMap;
  defaultTasksView: DefaultTasksView;
  microCelebrationEnabled: boolean;
  breakBlockedDomains: string[];
  /** Fase 17: sugestões desligadas que não têm chave própria (ver `utils/suggestions.ts`). */
  mutedSuggestions: string[];
  /** Fase 16 (item 16): sinais e pesos configuráveis da função de recompensa do aprendizado. */
  learningReward?: LearningRewardConfig;
  learnedPreferences?: LearnedPreferences;
}

export type RewardSignalKey =
  'explicitFeedback' | 'completedSameDay' | 'postponedAgain' | 'ignoredSuggestion';

export interface LearningRewardSignalConfig {
  enabled: boolean;
  weight: number;
}

export type LearningRewardConfig = Record<RewardSignalKey, LearningRewardSignalConfig>;

export const DEFAULT_LEARNING_REWARD: LearningRewardConfig = {
  explicitFeedback: { enabled: true, weight: 100 },
  completedSameDay: { enabled: false, weight: 80 },
  postponedAgain: { enabled: false, weight: 60 },
  ignoredSuggestion: { enabled: false, weight: 30 },
};

export interface LearnedPreferences {
  tagMultipliers: Record<string, number>;
  peakHour: number | null;
  preferredFocusMinutes: number | null;
  updatedAt: string | null;
}

export type CognitiveModuleKey =
  'woop' | 'brainDump' | 'deepWorkScore' | 'variableRewards' | 'freshStart';
export type EnabledModulesMap = Record<CognitiveModuleKey, boolean>;
export type ProgressSourcesMap = Record<
  'github' | 'guardian' | 'calendar' | 'document' | 'study',
  boolean
>;
export type DefaultTasksView = 'mural' | 'day' | 'list';

export type EmaQuestionKey = 'energy' | 'mood' | 'anxiety' | 'clarity';
export type VariableRewardTier = 'off' | 'light' | 'medium' | 'high';

export const DEFAULT_SETTINGS: Settings = {
  silenceNotifications: false,
  soundEnabled: true,
  notificationTimeBeforeDueMinutes: 10,
  wipLimit: 3,
  pomodoroFocusMin: 25,
  pomodoroShortBreakMin: 5,
  pomodoroLongBreakMin: 15,
  idleMinutes: 30,
  dailyCapacityMinutes: 240,
  deadlineReminderHour: 9,
  shutdownHour: 22,
  notifyShutdown: true,
  notifySessionEnd: true,
  notifyAnchors: 'with-tasks',
  notifyKitchen: true,
  notifyVigil: true,
  deadlineReminderLeadDays: 0,
  planWeightDeadline: 100,
  planWeightPriority: 100,
  planWeightWave: 100,
  planWeightDependencies: 100,
  minimalToday: true,
  dayPlanAiEnabled: true,
  notifyDeadline: true,
  notifyIdle: false,
  lastWeeklyReviewAt: null,
  savedViews: [],
  gamificationEnabled: true,
  gamificationPaused: false,
  penaltiesEnabled: false,
  gentleMode: false,
  hpGraceHours: 48,
  hpLossPerDay: 5,
  variableRewardsTier: 'off',
  lootDropsEnabled: true,
  streakFreezesPerMonth: 2,
  rewardWeightEffort: 100,
  rewardWeightFocus: 100,
  deepFocusBonus: 50,
  noiseWarnings: false,
  durabilityEnabled: false,
  deepMissionMinDifficulty: 3,
  deepMissionMinPomodoros: 3,
  dayModesEnabled: true,
  dayBerserkMargin: 15,
  daySurvivalMargin: 15,
  daySurvivalFloor: 40,
  restedXpEnabled: true,
  vitalInteractionsEnabled: true,
  longFocusMinutes: 90,
  vitalAlertsEnabled: true,
  rpePromptEnabled: true,
  debriefEnabled: true,
  ultradianBreakEnabled: true,
  ultradianBreakMinutes: 0,
  pushNotificationsEnabled: false,
  privateMode: false,
  quietHoursUseRoutineSleep: true,
  quietHoursStart: 1320,
  quietHoursEnd: 420,
  rogueliteEnabled: false,
  monitoringEnabled: false,
  monitoringPaused: false,
  monitoringIntervalMinutes: 30,
  monitoringAiMaxPerDay: 20,
  distractionStreakThreshold: 2,
  emaEnabled: false,
  emaQuestions: ['energy', 'anxiety'],
  cognitiveVisibleLimit: 7,
  chunkingThreshold: 7,
  enabledModules: {
    woop: true,
    brainDump: true,
    deepWorkScore: true,
    variableRewards: true,
    freshStart: true,
  },
  progressSources: {
    github: false,
    guardian: false,
    calendar: false,
    document: false,
    study: false,
  },
  defaultTasksView: 'mural',
  microCelebrationEnabled: true,
  breakBlockedDomains: ['instagram.com', 'tiktok.com', 'x.com', 'reddit.com', 'youtube.com'],
  mutedSuggestions: [],
  learningReward: {
    explicitFeedback: { ...DEFAULT_LEARNING_REWARD.explicitFeedback },
    completedSameDay: { ...DEFAULT_LEARNING_REWARD.completedSameDay },
    postponedAgain: { ...DEFAULT_LEARNING_REWARD.postponedAgain },
    ignoredSuggestion: { ...DEFAULT_LEARNING_REWARD.ignoredSuggestion },
  },
  learnedPreferences: {
    tagMultipliers: {},
    peakHour: null,
    preferredFocusMinutes: null,
    updatedAt: null,
  },
};

const settings = ref<Partial<Settings> | null>(null);
const loading = ref(false);
let inflight: Promise<void> | null = null;

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetSettingsState() {
  settings.value = null;
  loading.value = false;
  inflight = null;
}

export const useSettings = () => {
  const { get, patch, post } = useApiFetch();

  /** O que o servidor mandou, completado com os padrões: sempre tem todos os campos. */
  const effective = computed<Settings>(() => ({ ...DEFAULT_SETTINGS, ...(settings.value ?? {}) }));

  const silenceNotifications = computed({
    get: () => effective.value.silenceNotifications,
    set: (value: boolean) => {
      if (settings.value) settings.value.silenceNotifications = value;
    },
  });

  const fetchSettings = async (userId: string = getUserId()) => {
    loading.value = true;
    try {
      settings.value = await get<Settings>(`/settings/${userId}`);
    } catch (error) {
      console.error('Failed to fetch settings:', error);
    } finally {
      loading.value = false;
    }
  };

  /** Busca na primeira vez e reaproveita depois; chamadas ao mesmo tempo dividem a mesma requisição. */
  const ensureSettings = (userId: string = getUserId()) => {
    if (settings.value) return Promise.resolve();
    inflight ??= fetchSettings(userId).finally(() => {
      inflight = null;
    });
    return inflight;
  };

  const updateSettings = async (userId: string = getUserId(), updateDto: Partial<Settings>) => {
    try {
      const response = await patch<Settings>(`/settings/${userId}`, updateDto);
      settings.value = response;
      return response;
    } catch (error) {
      console.error('Failed to update settings:', error);
      throw error;
    }
  };

  const toggleSilenceNotifications = async (userId: string = getUserId()) => {
    try {
      const response = await post<Settings>(`/settings/${userId}/toggle-silence-notifications`);
      settings.value = response;
      return response;
    } catch (error) {
      console.error('Failed to toggle silence notifications:', error);
      throw error;
    }
  };

  return {
    settings,
    effective,
    loading,
    silenceNotifications,
    fetchSettings,
    ensureSettings,
    updateSettings,
    toggleSilenceNotifications,
  };
};
