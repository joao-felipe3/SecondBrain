import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';
import type { ExplainTask } from '../../ai/services/tasks/day-plan-explain-ai.service';
import type { Focus, Morning, NightPlanInput } from '../services/planning/night-plan.util';

export const NIGHT_PLAN_STATUS = ['open', 'accepted', 'ignored'] as const;
export type NightPlanStatus = (typeof NIGHT_PLAN_STATUS)[number];

const KEEP_DAYS = 90;

/** O que a IA recebeu para escrever os motivos, e o que ela respondeu. */
export interface NightPlanWording {
  prompt: string;
  version: number;
  sent: ExplainTask[];
  whys: Array<{ id: string; why: string }>;
  /** Por que não há texto da IA; vazio quando há. */
  failure: string;
}

/**
 * A sugestão de focos de um dia (Fase 16, itens 1, 2, 5, 23, 26 e 27, ADR-036). Guarda a entrada da regra e não o
 * resultado: refazer a conta dá sempre o mesmo plano.
 */
@Schema({ collection: 'night_plans', timestamps: true })
export class NightPlan {
  @Prop({ required: true })
  userId!: string;

  /** Dia local (AAAA-MM-DD). */
  @Prop({ required: true })
  day!: string;

  @Prop({ required: true })
  version!: number;

  @Prop({ required: true })
  tzOffsetMinutes!: number;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  input!: NightPlanInput;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  wording!: NightPlanWording | null;

  /** O que a pessoa trocou, na ordem. */
  @Prop({ type: [String], default: [] })
  skipped!: string[];

  @Prop({ type: String, enum: NIGHT_PLAN_STATUS, default: 'open' })
  status!: NightPlanStatus;

  /** Os focos aceitos e a conta que os deu, com a rotina e a Energia daquela manhã. */
  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  accepted!: { focuses: Focus[]; input: NightPlanInput; morning: Morning } | null;

  @Prop({ type: Date, required: true })
  builtAt!: Date;
}

export const NightPlanSchema = SchemaFactory.createForClass(NightPlan);
NightPlanSchema.index({ userId: 1, day: 1 }, { unique: true });
NightPlanSchema.index({ builtAt: 1 }, { expireAfterSeconds: KEEP_DAYS * 86_400 });
