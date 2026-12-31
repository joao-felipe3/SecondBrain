import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  PAIN_ACTIONS_TAKEN,
  PAIN_BODY_AREAS,
  PAIN_SENSATIONS,
  PAIN_SEVERITIES,
  type PainActionTaken,
  type PainBodyArea,
  type PainSensation,
  type PainSeverity,
} from '../training.types';

/**
 * Registro seguro de dor ou desconforto durante/após o treino (Fase 19, item 28).
 * Diário de cuidado: nunca diagnostica; orienta pausar/trocar e buscar profissional se persistir.
 */
@Schema({ collection: 'training_pain_logs', timestamps: true })
export class TrainingPainLog extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  date: string;

  @Prop({ required: true, enum: PAIN_BODY_AREAS, default: 'other' })
  bodyArea: PainBodyArea;

  @Prop({ type: String, default: null })
  exerciseId: string | null;

  @Prop({ type: String, maxlength: 120, default: null })
  exerciseName: string | null;

  @Prop({ type: String, default: null })
  workoutLogId: string | null;

  @Prop({ required: true, enum: PAIN_SEVERITIES, default: 'mild' })
  severity: PainSeverity;

  @Prop({ required: true, enum: PAIN_SENSATIONS, default: 'tightness' })
  sensation: PainSensation;

  @Prop({ required: true, enum: PAIN_ACTIONS_TAKEN, default: 'stopped_exercise' })
  actionTaken: PainActionTaken;

  @Prop({ trim: true, maxlength: 400, default: '' })
  notes: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const TrainingPainLogSchema = SchemaFactory.createForClass(TrainingPainLog);
TrainingPainLogSchema.index({ userId: 1, date: -1 });
TrainingPainLogSchema.index({ userId: 1, bodyArea: 1, date: -1 });
