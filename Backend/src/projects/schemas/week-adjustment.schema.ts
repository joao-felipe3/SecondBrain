import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/** Respostas às propostas de ajuste da semana, um documento por pessoa (Fase 15B, item 24). */
@Schema({ collection: 'week_adjustments', timestamps: true })
export class WeekAdjustment extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  /** O que não volta a ser proposto até o dia local `until`, incluído. */
  @Prop({ type: [{ _id: false, key: String, until: String }], default: [] })
  ignored!: Array<{ key: string; until: string }>;
}

export const WeekAdjustmentSchema = SchemaFactory.createForClass(WeekAdjustment);
