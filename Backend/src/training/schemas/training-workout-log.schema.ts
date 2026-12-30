import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  CARDIO_SOURCES,
  CARDIO_ZONES,
  MUSCLE_GROUPS,
  PROGRESSION_DECISIONS,
  TRAINING_SESSION_KINDS,
  type CardioEntryData,
  type CardioSource,
  type CardioZone,
  type MuscleGroup,
  type ProgressionDecision,
  type TrainingSessionKind,
  type WorkoutExerciseLogData,
  type WorkoutSetLogData,
} from '../training.types';

@Schema({ _id: false })
class WorkoutSetSubdoc {
  @Prop({ required: true, min: 1, max: 30 })
  setNumber: number;

  @Prop({ required: true, min: 0, max: 500, default: 0 })
  reps: number;

  @Prop({ required: true, min: 0, max: 1500, default: 0 })
  weightKg: number;

  @Prop({ type: Number, min: 1, max: 10, default: null })
  rpe: number | null;

  @Prop({ type: Number, min: 0, max: 10, default: null })
  rir: number | null;

  @Prop({ required: true, min: 0, max: 900, default: 90 })
  restSeconds: number;

  @Prop({ default: true })
  completed: boolean;

  @Prop({ default: false })
  isWarmup: boolean;

  @Prop({ trim: true, maxlength: 200, default: '' })
  notes: string;
}

@Schema({ _id: false })
class WorkoutExerciseSubdoc {
  @Prop({ type: String, default: null })
  exerciseId: string | null;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, enum: MUSCLE_GROUPS, default: 'full_body' })
  muscleGroup: MuscleGroup;

  @Prop({ required: true, min: 1, max: 20, default: 3 })
  targetSets: number;

  @Prop({ required: true, trim: true, maxlength: 24, default: '8-12' })
  targetReps: string;

  @Prop({ required: true, min: 15, max: 600, default: 90 })
  restSeconds: number;

  @Prop({ type: String, maxlength: 120, default: null })
  substitutedFrom: string | null;

  @Prop({ required: true, enum: PROGRESSION_DECISIONS, default: 'pending' })
  progressionDecision: ProgressionDecision;

  @Prop({ type: [WorkoutSetSubdoc], default: [] })
  sets: WorkoutSetLogData[];

  @Prop({ trim: true, maxlength: 300, default: '' })
  notes: string;
}

@Schema({ _id: false })
class CardioEntrySubdoc {
  @Prop({ required: true, trim: true, maxlength: 80 })
  modality: string;

  @Prop({ required: true, min: 1, max: 600 })
  durationMinutes: number;

  @Prop({ type: Number, min: 0, max: 300, default: null })
  distanceKm: number | null;

  @Prop({ type: String, enum: CARDIO_ZONES, default: null })
  zone: CardioZone | null;

  @Prop({ type: Number, min: 30, max: 240, default: null })
  avgHeartRateBpm: number | null;

  @Prop({ type: Number, min: 30, max: 240, default: null })
  maxHeartRateBpm: number | null;

  @Prop({ type: Number, min: 0, max: 200000, default: null })
  steps: number | null;

  @Prop({ required: true, enum: CARDIO_SOURCES, default: 'manual' })
  source: CardioSource;

  @Prop({ trim: true, maxlength: 300, default: '' })
  notes: string;
}

/**
 * Registro de sessão executada na academia ou cardio (Fase 19, itens 24–27).
 * Suporta idempotência por `clientId` para sincronização segura da fila offline.
 */
@Schema({ collection: 'training_workout_logs', timestamps: true })
export class TrainingWorkoutLog extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ type: String, maxlength: 80, default: null })
  clientId: string | null;

  @Prop({ required: true, trim: true, maxlength: 10 })
  date: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  weekStart: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  title: string;

  @Prop({ required: true, enum: TRAINING_SESSION_KINDS, default: 'hypertrophy' })
  kind: TrainingSessionKind;

  @Prop({ type: String, default: null })
  microcycleWeekStart: string | null;

  @Prop({ type: String, default: null })
  microcycleSessionId: string | null;

  @Prop({ required: true, min: 1, max: 480, default: 45 })
  durationMinutes: number;

  @Prop({ type: String, default: null })
  startedAt: string | null;

  @Prop({ type: String, default: null })
  finishedAt: string | null;

  @Prop({ type: Number, min: 1, max: 10, default: null })
  sessionRpe: number | null;

  @Prop({ type: [WorkoutExerciseSubdoc], default: [] })
  exercises: WorkoutExerciseLogData[];

  @Prop({ type: CardioEntrySubdoc, default: null })
  cardio: CardioEntryData | null;

  @Prop({ trim: true, maxlength: 600, default: '' })
  notes: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const TrainingWorkoutLogSchema = SchemaFactory.createForClass(TrainingWorkoutLog);
TrainingWorkoutLogSchema.index({ userId: 1, date: -1 });
TrainingWorkoutLogSchema.index(
  { userId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } },
);
