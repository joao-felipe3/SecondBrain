import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { CYCLE_WEEKS, type CycleWeeks } from '../rules/cycle-plan.util';

/** O plano em curso, um por pessoa. Guarda só as escolhas: o andamento é sempre recalculado (ADR-031). */
@Schema({ collection: 'cycle_plans', timestamps: true })
export class CyclePlan extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  /** Dia local (AAAA-MM-DD) em que a primeira semana começa. */
  @Prop({ type: String, required: true })
  from!: string;

  @Prop({ type: Number, enum: CYCLE_WEEKS, required: true })
  weeks!: CycleWeeks;

  @Prop({ type: String, required: true })
  mainId!: string;

  /** Minutos de foco por semana. */
  @Prop({ type: Number, required: true })
  mainGoal!: number;

  @Prop({ type: String, default: null })
  supportId!: string | null;

  @Prop({ type: Number, default: null })
  supportGoal!: number | null;

  /** Metas menores só na semana do plano que começa em `from` (ADR-032). */
  @Prop({ type: Object, default: null })
  eased!: { from: string; main?: number | null; support?: number | null } | null;

  /** A série do hábito que a pessoa não quer deixar cair. */
  @Prop({ type: String, default: null })
  habitId!: string | null;
}

export const CyclePlanSchema = SchemaFactory.createForClass(CyclePlan);
