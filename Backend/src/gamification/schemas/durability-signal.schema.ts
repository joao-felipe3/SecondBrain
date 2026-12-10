import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import {
  DURABILITY_PILLARS,
  SIGNAL_SOURCES,
  type Pillar,
  type SignalSource,
} from '../rules/durability-rules.util';

/**
 * Sinal diário de Durabilidade por pilar (Fase 9, Fatia 4). Cada registro guarda o dia local (AAAA-MM-DD), o valor
 * (0 a 100) e a origem (`manual`, `upkeep`, `health`) para a Fase 14 só acrescentar `health` ao Sono.
 */
@Schema({ collection: 'durability_signals', timestamps: true })
export class DurabilitySignal extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, enum: DURABILITY_PILLARS })
  pillar: Pillar;

  /** Dia local (AAAA-MM-DD). */
  @Prop({ required: true })
  day: string;

  @Prop({ required: true, min: 0, max: 100 })
  value: number;

  @Prop({ required: true, enum: SIGNAL_SOURCES })
  source: SignalSource;

  createdAt?: Date;
  updatedAt?: Date;
}

export const DurabilitySignalSchema = SchemaFactory.createForClass(DurabilitySignal);
DurabilitySignalSchema.index({ userId: 1, pillar: 1, day: 1, source: 1 }, { unique: true });
DurabilitySignalSchema.index({ userId: 1, day: 1 });
DurabilitySignalSchema.plugin(trackChanges('game'));
