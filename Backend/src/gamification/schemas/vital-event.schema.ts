import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  VITAL_CAUSES,
  VITAL_SOURCES,
  VITALS,
  type Vital,
  type VitalCause,
  type VitalSource,
} from '../rules/vitals';

/**
 * Uma mudança de Energia ou Sanidade, com a origem (ADR-023). O HP continua no livro-razão e a Durabilidade nos
 * sinais diários, que já guardam a origem deles.
 */
@Schema({ collection: 'vital_events', timestamps: true })
export class VitalEvent extends Document {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: String, required: true, enum: VITALS })
  vital: Vital;

  /** Quanto mudou de fato, já dentro da faixa 0 a 100. */
  @Prop({ type: Number, required: true })
  delta: number;

  /** Valor depois da mudança. */
  @Prop({ type: Number, required: true, min: 0, max: 100 })
  value: number;

  @Prop({ type: String, required: true, enum: VITAL_SOURCES })
  source: VitalSource;

  @Prop({ type: String, required: true, enum: VITAL_CAUSES })
  cause: VitalCause;

  @Prop({ type: String, default: null })
  causeKey: string | null;

  @Prop({ type: Date, required: true })
  occurredAt: Date;
}

export const VitalEventSchema = SchemaFactory.createForClass(VitalEvent);
VitalEventSchema.index({ userId: 1, vital: 1, occurredAt: -1 });
// a mesma causa não mexe duas vezes no mesmo vital; sem chave, não há limite
VitalEventSchema.index(
  { userId: 1, vital: 1, causeKey: 1 },
  { unique: true, partialFilterExpression: { causeKey: { $type: 'string' } } },
);
