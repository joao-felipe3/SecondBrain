import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { PlanRole } from '../../mirror/rules/cycle-plan.util';

/** O último ajuste aceito, para poder desfazer. */
export type LastAdjustment =
  | { key: string; kind: 'move'; taskId: string; from: Date; to: Date }
  | { key: string; kind: 'goal'; role: PlanRole; projectId: string; from: number | null; to: number };

/** Respostas às propostas de ajuste da semana, um documento por pessoa (Fase 15B, item 24). */
@Schema({ collection: 'week_adjustments', timestamps: true })
export class WeekAdjustment extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  /** O que não volta a ser proposto até o dia local `until`, incluído. */
  @Prop({ type: [{ _id: false, key: String, until: String }], default: [] })
  ignored!: Array<{ key: string; until: string }>;

  @Prop({ type: Object, default: null })
  last!: LastAdjustment | null;
}

export const WeekAdjustmentSchema = SchemaFactory.createForClass(WeekAdjustment);
