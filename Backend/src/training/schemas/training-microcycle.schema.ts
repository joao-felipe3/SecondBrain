import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  MUSCLE_GROUPS,
  TRAINING_SESSION_KINDS,
  TRAINING_SESSION_STATUSES,
  TRAINING_WEEK_INTENSITIES,
  type MicrocycleSessionData,
  type MuscleGroup,
  type PlannedExerciseItem,
  type TrainingSessionKind,
  type TrainingSessionStatus,
  type TrainingWeekIntensity,
} from '../training.types';

@Schema({ _id: false })
class PlannedExerciseSubdoc {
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

  @Prop({ type: Number, min: 4, max: 10, default: null })
  targetRpe: number | null;

  @Prop({ required: true, min: 15, max: 600, default: 90 })
  restSeconds: number;

  @Prop({ trim: true, maxlength: 200, default: '' })
  notes: string;
}

@Schema({ _id: false })
class MicrocycleSessionSubdoc {
  @Prop({ required: true, trim: true, maxlength: 64 })
  id: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  date: string;

  @Prop({ required: true, min: 0, max: 6 })
  dayOfWeek: number;

  @Prop({ required: true, trim: true, maxlength: 120 })
  title: string;

  @Prop({ required: true, enum: TRAINING_SESSION_KINDS, default: 'hypertrophy' })
  kind: TrainingSessionKind;

  @Prop({ required: true, min: 0, max: 1439, default: 18 * 60 })
  plannedMinute: number;

  @Prop({ required: true, min: 10, max: 240, default: 60 })
  durationMinutes: number;

  @Prop({ required: true, enum: TRAINING_WEEK_INTENSITIES, default: 'medium' })
  intensity: TrainingWeekIntensity;

  @Prop({ type: [String], enum: MUSCLE_GROUPS, default: [] })
  muscleGroups: MuscleGroup[];

  @Prop({ type: [PlannedExerciseSubdoc], default: [] })
  plannedExercises: PlannedExerciseItem[];

  @Prop({ required: true, enum: TRAINING_SESSION_STATUSES, default: 'planned' })
  status: TrainingSessionStatus;

  @Prop({ type: String, maxlength: 160, default: null })
  routineHint: string | null;

  @Prop({ type: String, default: null })
  routineCommitmentId: string | null;

  @Prop({ type: String, maxlength: 260, default: null })
  recoveryWarning: string | null;

  @Prop({ trim: true, maxlength: 400, default: '' })
  notes: string;
}

/**
 * Microciclo semanal real de treino, com sessões encaixadas na Rotina Invisível
 * e remarcação que respeita a recuperação muscular (Fase 19, item 22).
 */
@Schema({ collection: 'training_microcycles', timestamps: true })
export class TrainingMicrocycle extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  weekStart: string;

  @Prop({ type: String, default: null })
  macrocycleId: string | null;

  @Prop({ type: String, default: null })
  mesocycleId: string | null;

  @Prop({ type: String, maxlength: 100, default: null })
  mesocycleTitle: string | null;

  @Prop({ required: true, enum: TRAINING_WEEK_INTENSITIES, default: 'medium' })
  weekIntensity: TrainingWeekIntensity;

  @Prop({ default: false })
  isDeload: boolean;

  @Prop({ trim: true, maxlength: 400, default: '' })
  notes: string;

  @Prop({ type: [MicrocycleSessionSubdoc], default: [] })
  sessions: MicrocycleSessionData[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const TrainingMicrocycleSchema = SchemaFactory.createForClass(TrainingMicrocycle);
TrainingMicrocycleSchema.index({ userId: 1, weekStart: 1 }, { unique: true });
