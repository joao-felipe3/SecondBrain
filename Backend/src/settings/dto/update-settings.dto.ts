import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import {
  ANCHOR_NOTICES,
  DEFAULT_TASKS_VIEWS,
  SAVED_VIEWS_LIMITS,
  VARIABLE_REWARD_TIERS,
  type AnchorNotices,
} from '../settings.defaults';

export class UpdateSettingsDto {
  @IsOptional()
  @IsBoolean()
  silenceNotifications?: boolean;

  @IsOptional()
  @IsBoolean()
  soundEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  notificationTimeBeforeDueMinutes?: number;

  /** Máximo de tarefas em "Em Andamento" (0 a 20; 0 desliga). Fora da faixa é limitado pelo serviço. */
  @IsOptional()
  @IsInt()
  wipLimit?: number;

  @IsOptional()
  @IsInt()
  pomodoroFocusMin?: number;

  @IsOptional()
  @IsInt()
  pomodoroShortBreakMin?: number;

  @IsOptional()
  @IsInt()
  pomodoroLongBreakMin?: number;

  @IsOptional()
  @IsInt()
  idleMinutes?: number;

  @IsOptional()
  @IsInt()
  dailyCapacityMinutes?: number;

  @IsOptional()
  @IsInt()
  rpgAiMaxPerDay?: number;

  @IsOptional()
  @IsInt()
  deadlineReminderHour?: number;

  @IsOptional()
  @IsInt()
  shutdownHour?: number;

  @IsOptional()
  @IsBoolean()
  notifyShutdown?: boolean;

  @IsOptional()
  @IsBoolean()
  notifySessionEnd?: boolean;

  @IsOptional()
  @IsIn(ANCHOR_NOTICES)
  notifyAnchors?: AnchorNotices;

  @IsOptional()
  @IsBoolean()
  notifyVigil?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyKitchen?: boolean;

  @IsOptional()
  @IsInt()
  deadlineReminderLeadDays?: number;

  @IsOptional()
  @IsInt()
  planWeightDeadline?: number;

  @IsOptional()
  @IsInt()
  planWeightPriority?: number;

  @IsOptional()
  @IsInt()
  planWeightWave?: number;

  @IsOptional()
  @IsInt()
  planWeightDependencies?: number;

  @IsOptional()
  @IsBoolean()
  minimalToday?: boolean;

  @IsOptional()
  @IsBoolean()
  dayPlanAiEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyDeadline?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyIdle?: boolean;

  // Fase 6: gamificação. Números fora da faixa são limitados pelo serviço.
  @IsOptional()
  @IsBoolean()
  gamificationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  gamificationPaused?: boolean;

  @IsOptional()
  @IsBoolean()
  penaltiesEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  gentleMode?: boolean;

  @IsOptional()
  @IsInt()
  hpGraceHours?: number;

  @IsOptional()
  @IsInt()
  hpLossPerDay?: number;

  @IsOptional()
  @IsIn([...VARIABLE_REWARD_TIERS])
  variableRewardsTier?: (typeof VARIABLE_REWARD_TIERS)[number];

  @IsOptional()
  @IsBoolean()
  lootDropsEnabled?: boolean;

  @IsOptional()
  @IsInt()
  streakFreezesPerMonth?: number;

  @IsOptional()
  @IsInt()
  rewardWeightEffort?: number;

  @IsOptional()
  @IsInt()
  rewardWeightFocus?: number;

  @IsOptional()
  @IsInt()
  deepFocusBonus?: number;

  @IsOptional()
  @IsBoolean()
  noiseWarnings?: boolean;

  @IsOptional()
  @IsBoolean()
  durabilityEnabled?: boolean;

  @IsOptional()
  @IsInt()
  deepMissionMinDifficulty?: number;

  @IsOptional()
  @IsInt()
  deepMissionMinPomodoros?: number;

  @IsOptional()
  @IsBoolean()
  pushNotificationsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  privateMode?: boolean;

  @IsOptional()
  @IsBoolean()
  quietHoursUseRoutineSleep?: boolean;

  @IsOptional()
  @IsInt()
  quietHoursStart?: number;

  @IsOptional()
  @IsInt()
  quietHoursEnd?: number;

  @IsOptional()
  @IsBoolean()
  rogueliteEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  monitoringEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  monitoringPaused?: boolean;

  @IsOptional()
  @IsInt()
  monitoringIntervalMinutes?: number;

  @IsOptional()
  @IsInt()
  monitoringAiMaxPerDay?: number;

  @IsOptional()
  @IsInt()
  distractionStreakThreshold?: number;

  @IsOptional()
  @IsBoolean()
  emaEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  emaQuestions?: string[];

  /** Fase 12: Arquitetura Cognitiva e autonomia de fluxo. */
  @IsOptional()
  @IsInt()
  cognitiveVisibleLimit?: number;

  @IsOptional()
  @IsInt()
  chunkingThreshold?: number;

  @IsOptional()
  @IsObject()
  enabledModules?: Record<string, boolean>;

  @IsOptional()
  @IsObject()
  progressSources?: Record<string, boolean>;

  @IsOptional()
  @IsIn(DEFAULT_TASKS_VIEWS)
  defaultTasksView?: (typeof DEFAULT_TASKS_VIEWS)[number];

  @IsOptional()
  @IsBoolean()
  microCelebrationEnabled?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  breakBlockedDomains?: string[];

  /** A lista inteira das sugestões desligadas (substitui a anterior). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  mutedSuggestions?: string[];

  /** Fase 16 (item 16): feature flags e pesos da função de recompensa do aprendizado. */
  @IsOptional()
  @IsObject()
  learningReward?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  learnedPreferences?: Record<string, unknown>;

  /** Data ISO da última revisão semanal; `null` limpa. */
  @IsOptional()
  @IsDateString()
  lastWeeklyReviewAt?: string | null;

  /**
   * Lista completa de visões salvas (substitui a anterior). O serviço descarta o que não tiver o formato esperado.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SAVED_VIEWS_LIMITS.maxViews)
  savedViews?: unknown[];

  /** Fase 14: Vitais do Herói. */
  @IsOptional()
  @IsBoolean()
  dayModesEnabled?: boolean;

  @IsOptional()
  @IsInt()
  dayBerserkMargin?: number;

  @IsOptional()
  @IsInt()
  daySurvivalMargin?: number;

  @IsOptional()
  @IsInt()
  daySurvivalFloor?: number;

  @IsOptional()
  @IsBoolean()
  restedXpEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  vitalInteractionsEnabled?: boolean;

  @IsOptional()
  @IsInt()
  longFocusMinutes?: number;

  @IsOptional()
  @IsBoolean()
  vitalAlertsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  rpePromptEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  debriefEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  ultradianBreakEnabled?: boolean;

  @IsOptional()
  @IsInt()
  ultradianBreakMinutes?: number;
}
