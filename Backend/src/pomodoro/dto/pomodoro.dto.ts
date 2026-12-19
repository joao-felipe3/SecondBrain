import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { SESSION_KINDS, SWITCH_REASONS } from '../pomodoro-session.schema';
import { MAX_SESSION_SECONDS } from '../pomodoro.service';

export class CreateSessionDto {
  @IsIn([...SESSION_KINDS])
  kind!: (typeof SESSION_KINDS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  taskId?: string;

  @IsInt()
  @Min(1)
  @Max(MAX_SESSION_SECONDS)
  plannedSeconds!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_SESSION_SECONDS)
  actualSeconds!: number;

  @IsBoolean()
  completed!: boolean;

  @IsOptional()
  @IsIn([...SWITCH_REASONS])
  switchReason?: (typeof SWITCH_REASONS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  intention?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  firstTouch?: string | null;

  @IsOptional()
  @IsObject()
  debrief?: Record<string, unknown> | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  interruptions?: unknown[];

  @IsISO8601()
  startedAt!: string;

  @IsISO8601()
  endedAt!: string;
}

export class ListSessionsQueryDto {
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  taskId?: string;
}

export class StartSessionDto {
  @IsIn([...SESSION_KINDS])
  kind!: (typeof SESSION_KINDS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  taskId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  successCriteria?: string;
}

export class DeepWorkTodayQueryDto {
  @IsOptional()
  @IsString()
  tzOffsetMinutes?: string;
}
