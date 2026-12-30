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
  CARDIO_SOURCES,
  CARDIO_ZONES,
  MUSCLE_GROUPS,
  PAIN_ACTIONS_TAKEN,
  PAIN_BODY_AREAS,
  PAIN_SENSATIONS,
  PAIN_SEVERITIES,
  PROGRESSION_DECISIONS,
  TRAINING_SESSION_KINDS,
  type CardioSource,
  type CardioZone,
  type MuscleGroup,
  type PainActionTaken,
  type PainBodyArea,
  type PainSensation,
  type PainSeverity,
  type ProgressionDecision,
  type TrainingSessionKind,
} from './training.types';

export class WorkoutSetLogDto {
  @IsInt()
  @Min(1)
  @Max(30)
  setNumber: number;

  @IsInt()
  @Min(0)
  @Max(500)
  reps: number;

  @IsNumber()
  @Min(0)
  @Max(1500)
  weightKg: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  rpe?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  rir?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(900)
  restSeconds?: number;

  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @IsOptional()
  @IsBoolean()
  isWarmup?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;
}

export class WorkoutExerciseLogDto {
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
  @IsInt()
  @Min(15)
  @Max(600)
  restSeconds?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  substitutedFrom?: string | null;

  @IsOptional()
  @IsIn(PROGRESSION_DECISIONS)
  progressionDecision?: ProgressionDecision;

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => WorkoutSetLogDto)
  sets: WorkoutSetLogDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CardioEntryDto {
  @IsString()
  @MaxLength(80)
  modality: string;

  @IsInt()
  @Min(1)
  @Max(600)
  durationMinutes: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  distanceKm?: number | null;

  @IsOptional()
  @IsIn(CARDIO_ZONES)
  zone?: CardioZone | null;

  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(240)
  avgHeartRateBpm?: number | null;

  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(240)
  maxHeartRateBpm?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200000)
  steps?: number | null;

  @IsOptional()
  @IsIn(CARDIO_SOURCES)
  source?: CardioSource;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CreateWorkoutLogDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  clientId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  date?: string;

  @IsString()
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsIn(TRAINING_SESSION_KINDS)
  kind?: TrainingSessionKind;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  microcycleWeekStart?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  microcycleSessionId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(480)
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  startedAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  finishedAt?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  sessionRpe?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => WorkoutExerciseLogDto)
  exercises?: WorkoutExerciseLogDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => CardioEntryDto)
  cardio?: CardioEntryDto | null;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  notes?: string;
}

export class ProgressionQueryItemDto {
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
}

export class ProgressionPreviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  weekStart?: string;

  @IsArray()
  @ArrayMaxSize(25)
  @ValidateNested({ each: true })
  @Type(() => ProgressionQueryItemDto)
  exercises: ProgressionQueryItemDto[];
}

export class CreatePainLogDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  date?: string;

  @IsIn(PAIN_BODY_AREAS)
  bodyArea: PainBodyArea;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  exerciseId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  exerciseName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  workoutLogId?: string | null;

  @IsIn(PAIN_SEVERITIES)
  severity: PainSeverity;

  @IsOptional()
  @IsIn(PAIN_SENSATIONS)
  sensation?: PainSensation;

  @IsOptional()
  @IsIn(PAIN_ACTIONS_TAKEN)
  actionTaken?: PainActionTaken;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}
