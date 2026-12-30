import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  MESOCYCLE_FOCUSES,
  MUSCLE_GROUPS,
  TRAINING_SESSION_KINDS,
  TRAINING_SESSION_STATUSES,
  TRAINING_WEEK_INTENSITIES,
  type MesocycleFocus,
  type MuscleGroup,
  type TrainingSessionKind,
  type TrainingSessionStatus,
  type TrainingWeekIntensity,
} from './training.types';

export class CreateExerciseDto {
  @IsString()
  @MaxLength(120)
  name: string;

  @IsIn(MUSCLE_GROUPS)
  muscleGroup: MuscleGroup;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsIn(MUSCLE_GROUPS, { each: true })
  secondaryMuscles?: MuscleGroup[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  equipment?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  substitutes?: string[];

  @IsOptional()
  @IsBoolean()
  isCardio?: boolean;
}

export class UpdateExerciseDto extends CreateExerciseDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  declare name: string;

  @IsOptional()
  @IsIn(MUSCLE_GROUPS)
  declare muscleGroup: MuscleGroup;

  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class CreateMacrocycleDto {
  @IsString()
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(260)
  goal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  startDate?: string;

  @IsString()
  @MaxLength(10)
  targetDate: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateMacrocycleDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(260)
  goal?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  startDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  targetDate?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class AddMesocycleDto {
  @IsString()
  @MaxLength(100)
  title: string;

  @IsIn(MESOCYCLE_FOCUSES)
  focus: MesocycleFocus;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  startDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  weeksCount?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  targetSessions?: number;

  @IsOptional()
  @IsBoolean()
  includeDeload?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class UpdateMesocycleWeekDto {
  @IsOptional()
  @IsIn(TRAINING_WEEK_INTENSITIES)
  intensity?: TrainingWeekIntensity;

  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(160)
  volumePercent?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(14)
  targetSessions?: number;

  @IsOptional()
  @IsNumber()
  @Min(4)
  @Max(10)
  targetRpe?: number;

  @IsOptional()
  @IsBoolean()
  isDeload?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class PlannedExerciseDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  exerciseId?: string | null;

  @IsString()
  @MaxLength(120)
  name: string;

  @IsIn(MUSCLE_GROUPS)
  muscleGroup: MuscleGroup;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  targetSets?: number;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  targetReps?: string;

  @IsOptional()
  @IsNumber()
  @Min(4)
  @Max(10)
  targetRpe?: number | null;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(600)
  restSeconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class CreateMicrocycleSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsString()
  @MaxLength(10)
  date: string;

  @IsString()
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsIn(TRAINING_SESSION_KINDS)
  kind?: TrainingSessionKind;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  plannedMinute?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(240)
  durationMinutes?: number;

  @IsOptional()
  @IsIn(TRAINING_WEEK_INTENSITIES)
  intensity?: TrainingWeekIntensity;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsIn(MUSCLE_GROUPS, { each: true })
  muscleGroups?: MuscleGroup[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PlannedExerciseDto)
  plannedExercises?: PlannedExerciseDto[];

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class UpdateMicrocycleSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsIn(TRAINING_SESSION_KINDS)
  kind?: TrainingSessionKind;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  plannedMinute?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(240)
  durationMinutes?: number;

  @IsOptional()
  @IsIn(TRAINING_WEEK_INTENSITIES)
  intensity?: TrainingWeekIntensity;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsIn(MUSCLE_GROUPS, { each: true })
  muscleGroups?: MuscleGroup[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PlannedExerciseDto)
  plannedExercises?: PlannedExerciseDto[];

  @IsOptional()
  @IsIn(TRAINING_SESSION_STATUSES)
  status?: TrainingSessionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class RescheduleSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsString()
  @MaxLength(10)
  targetDate: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  plannedMinute?: number;
}

export class ReserveSessionRoutineDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;
}
