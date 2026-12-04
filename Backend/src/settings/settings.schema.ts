import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { SETTINGS_DEFAULTS, type SavedView } from './settings.defaults';
import { Document } from 'mongoose';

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

  @Prop({ default: SETTINGS_DEFAULTS.quickAddAiMaxPerDay })
  quickAddAiMaxPerDay: number;

  @Prop({ default: SETTINGS_DEFAULTS.deadlineReminderHour })
  deadlineReminderHour: number;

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

  @Prop({ default: SETTINGS_DEFAULTS.notifyDeadline })
  notifyDeadline: boolean;

  @Prop({ default: SETTINGS_DEFAULTS.notifyIdle })
  notifyIdle: boolean;

  @Prop({ type: Date, default: null })
  lastWeeklyReviewAt: Date | null;

  /** Visões salvas do mural (filtros e ordenação com nome). A lista inteira é trocada a cada gravação. */
  @Prop({ type: [Object], default: [] })
  savedViews: SavedView[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
SettingsSchema.index({ userId: 1 });
