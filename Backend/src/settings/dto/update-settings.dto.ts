import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
} from 'class-validator';
import { SAVED_VIEWS_LIMITS } from '../settings.defaults';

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
  quickAddAiMaxPerDay?: number;

  @IsOptional()
  @IsInt()
  deadlineReminderHour?: number;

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
  notifyDeadline?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyIdle?: boolean;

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
}
