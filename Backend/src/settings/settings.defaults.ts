// Padrões e limites das configurações de produtividade (Fase 5). Usados pelo schema, pelo serviço e pelos testes.

import { PROGRESS_SOURCES_OFF } from '../progress/rules/progress-sources';
import { normalizeLearningReward } from './learning-reward';
import type { MutableSuggestion } from './muted-suggestions';

export interface NumericLimit {
  min: number;
  max: number;
}

/** Valores novos, com a faixa aceita: fora dela o serviço limita ao mínimo ou ao máximo. */
export const PRODUCTIVITY_LIMITS = {
  /** Máximo de tarefas em "Em Andamento"; 0 desliga o limite. */
  wipLimit: { min: 0, max: 20 },
  pomodoroFocusMin: { min: 1, max: 120 },
  pomodoroShortBreakMin: { min: 1, max: 60 },
  pomodoroLongBreakMin: { min: 1, max: 120 },
  /** Minutos sem atividade antes de sugerir a retomada. */
  idleMinutes: { min: 1, max: 240 },
  /** Minutos de trabalho que cabem num dia (base dos blocos e do replanejamento). */
  dailyCapacityMinutes: { min: 30, max: 1440 },
  /** Chamadas de IA por dia no Gerador de Masmorras (Fase 10); 0 usa só geração procedural local. */
  rpgAiMaxPerDay: { min: 0, max: 500 },
  /** Hora do dia (0 a 23) a partir da qual o lembrete de prazo pode aparecer. */
  deadlineReminderHour: { min: 0, max: 23 },
  /** Hora (0 a 23) em que o app aberto lembra de encerrar o dia (ritual do `/day`). */
  shutdownHour: { min: 0, max: 23 },
  /** 0 = avisa no dia do prazo; 1 = avisa na véspera. */
  deadlineReminderLeadDays: { min: 0, max: 1 },
  /** Pesos do plano do dia, em % (100 = o padrão; 0 ignora aquele fator; 200 dobra). */
  planWeightDeadline: { min: 0, max: 200 },
  planWeightPriority: { min: 0, max: 200 },
  planWeightWave: { min: 0, max: 200 },
  planWeightDependencies: { min: 0, max: 200 },
  // Fase 6 (gamificação): graça e perda de HP, congelamentos de streak e os pesos da recompensa.
  /** Horas sem nenhuma ação antes de o HP começar a cair. */
  hpGraceHours: { min: 12, max: 168 },
  /** Quanto HP cai por dia depois da graça (penalidade leve). */
  hpLossPerDay: { min: 1, max: 25 },
  /** Congelamentos de streak por mês (o plano pede 1 a 2; 0 desliga). */
  streakFreezesPerMonth: { min: 0, max: 2 },
  /** Pesos da recompensa, em % (100 = padrão; 0 ignora o fator; 200 dobra). */
  rewardWeightEffort: { min: 0, max: 200 },
  rewardWeightFocus: { min: 0, max: 200 },
  /** Bônus do trabalho profundo, em % sobre XP e moedas (0 desliga). */
  deepFocusBonus: { min: 0, max: 200 },
  /** Fase 9 (Durabilidade): dificuldade mínima e pomodoros planejados mínimos da missão profunda. */
  deepMissionMinDifficulty: { min: 1, max: 5 },
  deepMissionMinPomodoros: { min: 1, max: 12 },
  /** Janela manual de Quiet Hours (minutos desde meia-noite). */
  quietHoursStart: { min: 0, max: 1439 },
  quietHoursEnd: { min: 0, max: 1439 },
  /** Fase 11: intervalo de captura (min), cota diária de IA e sequência de distração. */
  monitoringIntervalMinutes: { min: 5, max: 240 },
  monitoringAiMaxPerDay: { min: 0, max: 500 },
  distractionStreakThreshold: { min: 1, max: 10 },
  /** Fase 12: limite visual 7±2 e limiar de chunking progressivo em projetos grandes. */
  cognitiveVisibleLimit: { min: 5, max: 9 },
  chunkingThreshold: { min: 5, max: 20 },
  /** Fase 14: pontos acima ou abaixo da média que mudam o modo do dia, e a Energia que sempre pede Survival. */
  dayBerserkMargin: { min: 5, max: 40 },
  daySurvivalMargin: { min: 5, max: 40 },
  daySurvivalFloor: { min: 0, max: 60 },
  /** Fase 14: minutos de foco sem pausa a partir dos quais a Sanidade cai. */
  longFocusMinutes: { min: 60, max: 180 },
  /** Fase 14: minutos de foco até sugerir a pausa; 0 usa o ritmo aprendido. */
  ultradianBreakMinutes: { min: 0, max: 90 },
} as const satisfies Record<string, NumericLimit>;

export type ProductivityNumericKey = keyof typeof PRODUCTIVITY_LIMITS;

/** Faixas da recompensa variável (bônus surpresa). Nasce desligada: sorte e escassez são opt-in (item 22). */
export const VARIABLE_REWARD_TIERS = ['off', 'light', 'medium', 'high'] as const;
export type VariableRewardTier = (typeof VARIABLE_REWARD_TIERS)[number];

/** Avisos que a pessoa liga e desliga um a um. */
export const NOTICE_BOOLEAN_KEYS = [
  'notifyDeadline',
  'notifyIdle',
  'notifyShutdown',
  'notifySessionEnd',
  'notifyVigil',
  'notifyKitchen',
] as const;

/** Quais âncoras avisam no celular quando começam. */
export const ANCHOR_NOTICES = ['off', 'with-tasks', 'all'] as const;
export type AnchorNotices = (typeof ANCHOR_NOTICES)[number];

/** Liga/desliga da gamificação, aceitos como booleanos no PATCH. */
export const GAME_BOOLEAN_KEYS = [
  'gamificationEnabled',
  'gamificationPaused',
  'penaltiesEnabled',
  'gentleMode',
  'noiseWarnings',
  'lootDropsEnabled',
  'durabilityEnabled',
  'pushNotificationsEnabled',
  'privateMode',
  'quietHoursUseRoutineSleep',
  'rogueliteEnabled',
  // Fase 14
  'dayModesEnabled',
  'restedXpEnabled',
  'vitalInteractionsEnabled',
  'vitalAlertsEnabled',
  'rpePromptEnabled',
  'debriefEnabled',
  'ultradianBreakEnabled',
] as const;
export type GameBooleanKey = (typeof GAME_BOOLEAN_KEYS)[number];

/** Catálogo de dimensões do check-in ultrarrápido EMA (Fase 11). */
export const EMA_QUESTION_KEYS = ['energy', 'mood', 'anxiety', 'clarity'] as const;
export type EmaQuestionKey = (typeof EMA_QUESTION_KEYS)[number];

export const MONITORING_BOOLEAN_KEYS = ['monitoringEnabled', 'monitoringPaused', 'emaEnabled'] as const;
export type MonitoringBooleanKey = (typeof MONITORING_BOOLEAN_KEYS)[number];

/** Fase 12: módulos opcionais de arquitetura cognitiva e visualizações padrão. */
export const COGNITIVE_MODULE_KEYS = [
  'woop',
  'brainDump',
  'deepWorkScore',
  'variableRewards',
  'freshStart',
] as const;
export type CognitiveModuleKey = (typeof COGNITIVE_MODULE_KEYS)[number];
export type EnabledModulesMap = Record<CognitiveModuleKey, boolean>;

export const DEFAULT_TASKS_VIEWS = ['mural', 'day', 'list'] as const;
export type DefaultTasksView = (typeof DEFAULT_TASKS_VIEWS)[number];

/** Fase 12 (Fatia 3): preferências aprendidas transparentes e resetáveis pelo usuário. */
export interface LearnedPreferences {
  tagMultipliers: Record<string, number>;
  peakHour: number | null;
  preferredFocusMinutes: number | null;
  updatedAt: string | null;
}

export const DEFAULT_LEARNED_PREFERENCES: LearnedPreferences = {
  tagMultipliers: {},
  peakHour: null,
  preferredFocusMinutes: null,
  updatedAt: null,
};

/** Fase 12: domínios sugeridos para evitar durante Pausa Limpa. */
export const DEFAULT_BREAK_BLOCKED_DOMAINS = [
  'instagram.com',
  'tiktok.com',
  'x.com',
  'reddit.com',
  'youtube.com',
] as const;

export interface DismissedSuggestionEntry {
  key: string;
  until: Date;
}

export const SETTINGS_DEFAULTS = {
  silenceNotifications: false,
  soundEnabled: true,
  notificationTimeBeforeDueMinutes: 10,
  wipLimit: 3,
  pomodoroFocusMin: 25,
  pomodoroShortBreakMin: 5,
  pomodoroLongBreakMin: 15,
  idleMinutes: 30,
  dailyCapacityMinutes: 240,
  rpgAiMaxPerDay: 20,
  deadlineReminderHour: 9,
  shutdownHour: 22,
  deadlineReminderLeadDays: 0,
  planWeightDeadline: 100,
  planWeightPriority: 100,
  planWeightWave: 100,
  planWeightDependencies: 100,
  /** A lista "Hoje" mostra só as 7 mais importantes (o resto fica em "mais N"). */
  minimalToday: true,
  /** O botão "Explicar com IA" do Plano do dia (só roda quando a pessoa pede). */
  dayPlanAiEnabled: true,
  notifyDeadline: true,
  notifyIdle: false,
  notifyShutdown: true,
  /** Fase 17 (item 30): o fim do foco e da pausa no celular, com o app fechado. */
  notifySessionEnd: true,
  notifyAnchors: 'with-tasks' as AnchorNotices,
  /** Os avisos da Vigília e do Guardião no celular. Sem efeito com a Vigília desligada ou em pausa. */
  notifyVigil: true,
  /** Fase 19 (item 11): os lembretes da véspera da Cozinha no celular. */
  notifyKitchen: true,
  lastWeeklyReviewAt: null as Date | null,
  savedViews: [] as SavedView[],
  // Fase 6: gamificação ligada por padrão (opt-out e pausa a qualquer hora, item 1).
  gamificationEnabled: true,
  gamificationPaused: false,
  /** Penalidades leves desligadas até a pessoa ligar (24/12/2026). Quem já tinha a escolha salva continua com ela. */
  penaltiesEnabled: false,
  gentleMode: false,
  hpGraceHours: 48,
  hpLossPerDay: 5,
  variableRewardsTier: 'off' as VariableRewardTier,
  /** Butim sorteado ao concluir missão difícil, de marco ou de prevenção (item 22: interruptor próprio). */
  lootDropsEnabled: true,
  streakFreezesPerMonth: 2,
  rewardWeightEffort: 100,
  rewardWeightFocus: 100,
  deepFocusBonus: 50,
  /** Aviso "isso está virando ruído" com sugestão de uma tarefa profunda: opt-in (item 24). */
  noiseWarnings: false,
  /** Fase 9 (Durabilidade): desligada por padrão, separada do HP; ao ligar, o passado é perdoado. */
  durabilityEnabled: false,
  deepMissionMinDifficulty: 3,
  deepMissionMinPomodoros: 3,
  /** Fase 10 (Fatia 4): Web Push opt-in, Quiet Hours e Modo Roguelite (Recuo ao Acampamento). */
  pushNotificationsEnabled: false,
  /** Fase 17 (item 10): avisos e telas do Guardião sem o texto de missões e regras. */
  privateMode: false,
  quietHoursUseRoutineSleep: true,
  quietHoursStart: 22 * 60,
  quietHoursEnd: 7 * 60,
  rogueliteEnabled: false,
  /** Fase 11: Monitoramento assistido (opt-in), privacidade, intervenções e EMA. */
  monitoringEnabled: false,
  monitoringPaused: false,
  monitoringIntervalMinutes: 30,
  monitoringAiMaxPerDay: 20,
  distractionStreakThreshold: 2,
  emaEnabled: false,
  emaQuestions: ['energy', 'anxiety'] as EmaQuestionKey[],
  /** Fase 12: Arquitetura Cognitiva, limite 7±2, chunking e autonomia de fluxo. */
  cognitiveVisibleLimit: 7,
  chunkingThreshold: 7,
  enabledModules: {
    woop: true,
    brainDump: true,
    deepWorkScore: true,
    variableRewards: true,
    freshStart: true,
  } as EnabledModulesMap,
  progressSources: PROGRESS_SOURCES_OFF,
  defaultTasksView: 'mural' as DefaultTasksView,
  microCelebrationEnabled: true,
  breakBlockedDomains: [...DEFAULT_BREAK_BLOCKED_DOMAINS] as string[],
  dismissedSuggestions: [] as DismissedSuggestionEntry[],
  mutedSuggestions: [] as MutableSuggestion[],
  learningReward: normalizeLearningReward(null),
  learnedPreferences: {
    tagMultipliers: {},
    peakHour: null,
    preferredFocusMinutes: null,
    updatedAt: null,
  } as LearnedPreferences,
  /** Fase 14 (Vitais): modos do dia, XP de descanso e interações entre vitais. */
  dayModesEnabled: true,
  dayBerserkMargin: 15,
  daySurvivalMargin: 15,
  daySurvivalFloor: 40,
  restedXpEnabled: true,
  vitalInteractionsEnabled: true,
  longFocusMinutes: 90,
  vitalAlertsEnabled: true,
  rpePromptEnabled: true,
  /** Fase 15B: a conversa curta no "Encerrar o dia". */
  debriefEnabled: true,
  ultradianBreakEnabled: true,
  ultradianBreakMinutes: 0,
};

/** Visões salvas do mural: até 20 por usuário, nome de até 40 caracteres. */
export const SAVED_VIEWS_LIMITS = {
  maxViews: 20,
  maxNameLength: 40,
  maxIdLength: 64,
  maxFilterLength: 64,
} as const;

export const SAVED_VIEW_FILTER_KEYS = [
  'projectFilter',
  'typeFilter',
  'priorityFilter',
  'statusFilter',
  'difficultyFilter',
  'dueFilter',
  'areaFilter',
] as const;
export const SAVED_VIEW_SORT_KEYS = ['', 'deadline', 'priority', 'difficulty', 'created'] as const;
export const SAVED_VIEW_SORT_DIRECTIONS = ['asc', 'desc'] as const;

export interface SavedView {
  id: string;
  name: string;
  filters: Partial<Record<(typeof SAVED_VIEW_FILTER_KEYS)[number], string>>;
  sort: {
    key: (typeof SAVED_VIEW_SORT_KEYS)[number];
    direction: (typeof SAVED_VIEW_SORT_DIRECTIONS)[number];
  };
}
