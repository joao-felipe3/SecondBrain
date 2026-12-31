import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import {
  ANCHOR_NOTICES,
  DEFAULT_LEARNED_PREFERENCES,
  SETTINGS_DEFAULTS,
  VARIABLE_REWARD_TIERS,
  DEFAULT_TASKS_VIEWS,
  type AnchorNotices,
  type DefaultTasksView,
  type DismissedSuggestionEntry,
  type EmaQuestionKey,
  type EnabledModulesMap,
  type LearnedPreferences,
  type SavedView,
  type VariableRewardTier,
} from './settings.defaults';
import { Document } from 'mongoose';
import { normalizeLearningReward, type LearningRewardConfig } from './learning-reward';
import type { MutableSuggestion } from './muted-suggestions';
import type { ProgressSourcesMap } from '../progress/rules/progress-sources';

@Schema({ collection: 'settings', timestamps: true })
export class Settings extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ default: false })
  silenceNotifications: boolean;

  @Prop({ default: false })
  soundEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.notificationTimeBeforeDueMinutes })
  notificationTimeBeforeDueMinutes: number;

  /** Máximo de tarefas em "Em Andamento"; 0 desliga o limite. */
  @Prop({ default: SETTINGS_DEFAULTS.wipLimit })
  wipLimit: number;

  @Prop({ default: SETTINGS_DEFAULTS.pomodoroFocusMin })
  pomodoroFocusMin: number;

  @Prop({ default: SETTINGS_DEFAULTS.pomodoroShortBreakMin })
  pomodoroShortBreakMin: number;

  @Prop({ default: SETTINGS_DEFAULTS.pomodoroLongBreakMin })
  pomodoroLongBreakMin: number;

  /** Minutos sem atividade antes de sugerir a retomada do foco. */
  @Prop({ default: SETTINGS_DEFAULTS.idleMinutes })
  idleMinutes: number;

  /** Minutos de trabalho que cabem num dia. */
  @Prop({ default: SETTINGS_DEFAULTS.dailyCapacityMinutes })
  dailyCapacityMinutes: number;

  @Prop({ default: SETTINGS_DEFAULTS.rpgAiMaxPerDay })
  rpgAiMaxPerDay: number;

  @Prop({ default: SETTINGS_DEFAULTS.deadlineReminderHour })
  deadlineReminderHour: number;

  /** Hora em que o app aberto lembra de encerrar o dia. */
  @Prop({ default: SETTINGS_DEFAULTS.shutdownHour })
  shutdownHour: number;

  @Prop({ default: SETTINGS_DEFAULTS.notifyKitchen })
  notifyKitchen: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.notifyShutdown })
  notifyShutdown: boolean;

  /** Fim do foco e da pausa no celular, com o app fechado. */
  @Prop({ default: SETTINGS_DEFAULTS.notifySessionEnd })
  notifySessionEnd: boolean;

  @Prop({ type: String, enum: ANCHOR_NOTICES, default: SETTINGS_DEFAULTS.notifyAnchors })
  notifyAnchors: AnchorNotices;

  /** Avisos da Vigília e do Guardião no celular, com o app fechado. */
  @Prop({ default: SETTINGS_DEFAULTS.notifyVigil })
  notifyVigil: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.deadlineReminderLeadDays })
  deadlineReminderLeadDays: number;

  @Prop({ default: SETTINGS_DEFAULTS.planWeightDeadline })
  planWeightDeadline: number;

  @Prop({ default: SETTINGS_DEFAULTS.planWeightPriority })
  planWeightPriority: number;

  @Prop({ default: SETTINGS_DEFAULTS.planWeightWave })
  planWeightWave: number;

  @Prop({ default: SETTINGS_DEFAULTS.planWeightDependencies })
  planWeightDependencies: number;

  @Prop({ default: SETTINGS_DEFAULTS.minimalToday })
  minimalToday: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.dayPlanAiEnabled })
  dayPlanAiEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.notifyDeadline })
  notifyDeadline: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.notifyIdle })
  notifyIdle: boolean;

  @Prop({ type: Date, default: null })
  lastWeeklyReviewAt: Date | null;

  // ------------------------------------------------------------------ Fase 6: gamificação

  @Prop({ default: SETTINGS_DEFAULTS.gamificationEnabled })
  gamificationEnabled: boolean;

  /** Pausado: nada é ganho nem perdido; os dados ficam. */
  @Prop({ default: SETTINGS_DEFAULTS.gamificationPaused })
  gamificationPaused: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.penaltiesEnabled })
  penaltiesEnabled: boolean;

  /** Modo Gentil: zera as perdas sem apagar o histórico. */
  @Prop({ default: SETTINGS_DEFAULTS.gentleMode })
  gentleMode: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.hpGraceHours })
  hpGraceHours: number;

  @Prop({ default: SETTINGS_DEFAULTS.hpLossPerDay })
  hpLossPerDay: number;

  @Prop({ type: String, enum: VARIABLE_REWARD_TIERS, default: SETTINGS_DEFAULTS.variableRewardsTier })
  variableRewardsTier: VariableRewardTier;

  /** Butim da missão: desligado, a tarefa rende só o XP e as moedas de sempre. */
  @Prop({ default: SETTINGS_DEFAULTS.lootDropsEnabled })
  lootDropsEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.streakFreezesPerMonth })
  streakFreezesPerMonth: number;

  @Prop({ default: SETTINGS_DEFAULTS.rewardWeightEffort })
  rewardWeightEffort: number;

  @Prop({ default: SETTINGS_DEFAULTS.rewardWeightFocus })
  rewardWeightFocus: number;

  @Prop({ default: SETTINGS_DEFAULTS.deepFocusBonus })
  deepFocusBonus: number;

  /** Aviso de ruído com sugestão de tarefa profunda (opt-in). */
  @Prop({ default: SETTINGS_DEFAULTS.noiseWarnings })
  noiseWarnings: boolean;

  /** Fase 9: Durabilidade desligada por padrão, separada do HP. */
  @Prop({ default: SETTINGS_DEFAULTS.durabilityEnabled })
  durabilityEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.deepMissionMinDifficulty })
  deepMissionMinDifficulty: number;

  @Prop({ default: SETTINGS_DEFAULTS.deepMissionMinPomodoros })
  deepMissionMinPomodoros: number;

  @Prop({ default: SETTINGS_DEFAULTS.pushNotificationsEnabled })
  pushNotificationsEnabled: boolean;

  /** Avisos e telas do Guardião sem o texto de missões e regras. */
  @Prop({ default: SETTINGS_DEFAULTS.privateMode })
  privateMode: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.quietHoursUseRoutineSleep })
  quietHoursUseRoutineSleep: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.quietHoursStart })
  quietHoursStart: number;

  @Prop({ default: SETTINGS_DEFAULTS.quietHoursEnd })
  quietHoursEnd: number;

  @Prop({ default: SETTINGS_DEFAULTS.rogueliteEnabled })
  rogueliteEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.monitoringEnabled })
  monitoringEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.monitoringPaused })
  monitoringPaused: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.monitoringIntervalMinutes })
  monitoringIntervalMinutes: number;

  @Prop({ default: SETTINGS_DEFAULTS.monitoringAiMaxPerDay })
  monitoringAiMaxPerDay: number;

  @Prop({ default: SETTINGS_DEFAULTS.distractionStreakThreshold })
  distractionStreakThreshold: number;

  @Prop({ default: SETTINGS_DEFAULTS.emaEnabled })
  emaEnabled: boolean;

  @Prop({ type: [String], default: () => [...SETTINGS_DEFAULTS.emaQuestions] })
  emaQuestions: EmaQuestionKey[];

  /** Fase 12: Arquitetura Cognitiva e autonomia de fluxo. */
  @Prop({ default: SETTINGS_DEFAULTS.cognitiveVisibleLimit })
  cognitiveVisibleLimit: number;

  @Prop({ default: SETTINGS_DEFAULTS.chunkingThreshold })
  chunkingThreshold: number;

  @Prop({ type: Object, default: () => ({ ...SETTINGS_DEFAULTS.enabledModules }) })
  enabledModules: EnabledModulesMap;

  /** Fase 15A: de onde o app pode deduzir progresso. Tudo desligado até a pessoa ligar. */
  @Prop({ type: Object, default: () => ({ ...SETTINGS_DEFAULTS.progressSources }) })
  progressSources: ProgressSourcesMap;

  @Prop({ type: String, enum: DEFAULT_TASKS_VIEWS, default: SETTINGS_DEFAULTS.defaultTasksView })
  defaultTasksView: DefaultTasksView;

  @Prop({ default: SETTINGS_DEFAULTS.microCelebrationEnabled })
  microCelebrationEnabled: boolean;

  @Prop({ type: [String], default: () => [...SETTINGS_DEFAULTS.breakBlockedDomains] })
  breakBlockedDomains: string[];

  @Prop({ type: [Object], default: [] })
  dismissedSuggestions: DismissedSuggestionEntry[];

  /** Fase 17: sugestões que a pessoa desligou de vez (as de cima só ficam quietas por um tempo). */
  @Prop({ type: [String], default: [] })
  mutedSuggestions: MutableSuggestion[];

  /** Fase 16 (item 16): sinais e pesos configuráveis da função de recompensa do aprendizado. */
  @Prop({ type: Object, default: () => normalizeLearningReward(null) })
  learningReward: LearningRewardConfig;

  @Prop({
    type: Object,
    default: () => ({ ...DEFAULT_LEARNED_PREFERENCES, tagMultipliers: {} }),
  })
  learnedPreferences: LearnedPreferences;

  /** Visões salvas do mural (filtros e ordenação com nome). A lista inteira é trocada a cada gravação. */
  @Prop({ type: [Object], default: [] })
  savedViews: SavedView[];

  /** Fase 14: Vitais do Herói (modos do dia, XP de descanso e interações). */
  @Prop({ default: SETTINGS_DEFAULTS.dayModesEnabled })
  dayModesEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.dayBerserkMargin })
  dayBerserkMargin: number;

  @Prop({ default: SETTINGS_DEFAULTS.daySurvivalMargin })
  daySurvivalMargin: number;

  @Prop({ default: SETTINGS_DEFAULTS.daySurvivalFloor })
  daySurvivalFloor: number;

  @Prop({ default: SETTINGS_DEFAULTS.restedXpEnabled })
  restedXpEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.vitalInteractionsEnabled })
  vitalInteractionsEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.longFocusMinutes })
  longFocusMinutes: number;

  @Prop({ default: SETTINGS_DEFAULTS.vitalAlertsEnabled })
  vitalAlertsEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.rpePromptEnabled })
  rpePromptEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.debriefEnabled })
  debriefEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.ultradianBreakEnabled })
  ultradianBreakEnabled: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.ultradianBreakMinutes })
  ultradianBreakMinutes: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
SettingsSchema.index({ userId: 1 });
