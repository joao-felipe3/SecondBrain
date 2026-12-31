import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/**
 * Medidas corporais opcionais (Fase 19, item 35).
 * Mostradas sempre como tendência neutra, sem julgamento e com lembrete desligado por padrão.
 * Ocultadas no modo sem números (`health_profiles.numberlessMode`).
 */
@Schema({ collection: 'body_measurements', timestamps: true })
export class BodyMeasurement extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  /** Data do registro (`YYYY-MM-DD`). */
  @Prop({ required: true, trim: true, index: true })
  date: string;

  @Prop({ type: Number, min: 20, max: 350, default: null })
  weightKg: number | null;

  @Prop({ type: Number, min: 30, max: 250, default: null })
  waistCm: number | null;

  @Prop({ type: Number, min: 40, max: 250, default: null })
  chestCm: number | null;

  @Prop({ type: Number, min: 40, max: 250, default: null })
  hipCm: number | null;

  @Prop({ type: Number, min: 15, max: 100, default: null })
  armCm: number | null;

  @Prop({ type: Number, min: 25, max: 150, default: null })
  thighCm: number | null;

  @Prop({ trim: true, maxlength: 300, default: '' })
  notes: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const BodyMeasurementSchema = SchemaFactory.createForClass(BodyMeasurement);
BodyMeasurementSchema.index({ userId: 1, date: -1 });
