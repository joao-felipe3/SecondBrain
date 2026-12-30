import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  COPING_KINDS,
  COPING_USED_VALUES,
  type CopingKind,
  type CopingUsed,
} from './academy-focus.rules';

export class SaveModuleNotesDto {
  @IsString()
  @MaxLength(8000)
  notes!: string;
}

export class LogStudySessionDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(360)
  durationMinutes!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  pomodorosCompleted?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  rpe?: number | null;

  @IsOptional()
  @IsBoolean()
  stuckSignal?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  notes?: string;

  @IsOptional()
  @IsIn(COPING_USED_VALUES)
  copingUsed?: CopingUsed;

  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsDateString()
  endedAt?: string;

  /** Quanto o cronômetro da tela realmente rodou. Só esse tempo vale XP; o que se digita à mão não. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(21600)
  timedSeconds?: number;
}

export class RequestCopingDto {
  @IsOptional()
  @IsIn(COPING_KINDS)
  kind?: CopingKind;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  symptom?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  currentRpe?: number;
}
