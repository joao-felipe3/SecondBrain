import { IsBoolean, IsDateString, IsInt, IsNumber, IsOptional } from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsBoolean()
  silenceNotifications?: boolean;

  @IsOptional()
  @IsBoolean()
  darkMode?: boolean;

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
  @IsBoolean()
  notifyDeadline?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyIdle?: boolean;

  /** Data ISO da última revisão semanal; `null` limpa. */
  @IsOptional()
  @IsDateString()
  lastWeeklyReviewAt?: string | null;
}
