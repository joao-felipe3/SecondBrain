import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import type { MomentFacts } from '../../journal/rules/moment-facts.util';
import {
  BOTTLENECKS,
  ESTIMATE_MISSES,
  WAYS,
  type Bottleneck,
  type EstimateMiss,
  type Way,
} from '../rules/debrief.util';

/** A resposta de uma conversa: só categorias, nunca texto livre (item 13). Pular também fica guardado. */
@Schema({ collection: 'debriefs', timestamps: true })
export class Debrief extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  /** Dia local da conclusão (AAAA-MM-DD). */
  @Prop({ type: String, required: true })
  day!: string;

  @Prop({ type: Boolean, default: false })
  skipped!: boolean;

  @Prop({ type: String, enum: [...BOTTLENECKS, null], default: null })
  bottleneck!: Bottleneck | null;

  @Prop({ type: String, enum: [...WAYS, null], default: null })
  worked!: Way | null;

  @Prop({ type: String, enum: [...ESTIMATE_MISSES, null], default: null })
  estimate!: EstimateMiss | null;

  @Prop({ type: String, enum: [...WAYS, null], default: null })
  fix!: Way | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  facts!: MomentFacts | null;

  @Prop({ type: Number, default: 0 })
  minutes!: number;

  @Prop({ type: Number, default: 0 })
  plannedMinutes!: number;

  @Prop({ type: Number, default: 0 })
  postponeCount!: number;
}

export const DebriefSchema = SchemaFactory.createForClass(Debrief);
// uma conversa por dia, mesmo com dois envios juntos
DebriefSchema.index({ userId: 1, day: 1 }, { unique: true });
DebriefSchema.index({ userId: 1, taskId: 1 });
