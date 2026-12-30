import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  MESOCYCLE_FOCUSES,
  TRAINING_WEEK_INTENSITIES,
  type MesocycleData,
  type MesocycleFocus,
  type MesocycleWeekPlan,
  type TrainingWeekIntensity,
} from '../training.types';

@Schema({ _id: false })
class MesocycleWeekSubdoc {
  @Prop({ required: true, min: 1, max: 24 })
  weekNumber: number;

  @Prop({ required: true, trim: true, maxlength: 10 })
  weekStart: string;

  @Prop({ required: true, enum: TRAINING_WEEK_INTENSITIES, default: 'medium' })
  intensity: TrainingWeekIntensity;

  @Prop({ required: true, min: 30, max: 160, default: 100 })
  volumePercent: number;

  @Prop({ required: true, min: 1, max: 14, default: 3 })
  targetSessions: number;

  @Prop({ required: true, min: 4, max: 10, default: 7.5 })
  targetRpe: number;

  @Prop({ default: false })
  isDeload: boolean;

  @Prop({ trim: true, maxlength: 200, default: '' })
  notes: string;
}

@Schema({ _id: false })
class MesocycleSubdoc {
  @Prop({ required: true, trim: true, maxlength: 64 })
  id: string;

  @Prop({ required: true, min: 1, max: 24 })
  order: number;

  @Prop({ required: true, trim: true, maxlength: 100 })
  title: string;

  @Prop({ required: true, enum: MESOCYCLE_FOCUSES, default: 'hypertrophy' })
  focus: MesocycleFocus;

  @Prop({ required: true, trim: true, maxlength: 10 })
  startDate: string;

  @Prop({ required: true, min: 1, max: 16, default: 4 })
  weeksCount: number;

  @Prop({ trim: true, maxlength: 300, default: '' })
  notes: string;

  @Prop({ type: [MesocycleWeekSubdoc], default: [] })
  weeks: MesocycleWeekPlan[];
}

/**
 * Macrociclo de treino com objetivo, data-alvo e mesociclos com semanas planejadas e semana leve (Itens 20 e 21).
 */
@Schema({ collection: 'training_macrocycles', timestamps: true })
export class TrainingMacrocycle extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  title: string;

  @Prop({ trim: true, maxlength: 260, default: '' })
  goal: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  startDate: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  targetDate: string;

  @Prop({ default: true })
  active: boolean;

  @Prop({ trim: true, maxlength: 500, default: '' })
  notes: string;

  @Prop({ type: [MesocycleSubdoc], default: [] })
  mesocycles: MesocycleData[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const TrainingMacrocycleSchema = SchemaFactory.createForClass(TrainingMacrocycle);
TrainingMacrocycleSchema.index({ userId: 1, active: 1, updatedAt: -1 });
