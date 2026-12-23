import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import type { LockSource } from '../rules/source-lock.util';

export const PASS_KINDS = ['paid', 'free'] as const;
export type PassKind = (typeof PASS_KINDS)[number];

/** Um passe (extensão da Fase 6): tempo contado para abrir as fontes de uma recompensa. */
@Schema({ collection: 'reward_passes', timestamps: true })
export class RewardPass extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  /** Pago: a chave da compra no razão. Grátis: o dia. Um repetido não cria outro. */
  @Prop({ type: String, required: true })
  key!: string;

  @Prop({ type: String, enum: PASS_KINDS, required: true })
  kind!: PassKind;

  @Prop({ type: String, required: true })
  rewardId!: string;

  /** Nome, fontes e duração de quando foi resgatado: editar a recompensa não mexe no que já foi pago. */
  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: [{ matchType: String, pattern: String }], required: true, _id: false })
  sources!: LockSource[];

  @Prop({ type: Number, required: true })
  minutes!: number;

  @Prop({ type: Number, required: true })
  remainingMs!: number;

  /** Correndo desde quando; `null` parado. */
  @Prop({ type: Date, default: null })
  runningSince!: Date | null;

  /** Dia local em que começou. Depois de começado, o que sobra só vale nesse dia. */
  @Prop({ type: String, default: null })
  startedDay!: string | null;
}

export const RewardPassSchema = SchemaFactory.createForClass(RewardPass);
RewardPassSchema.index({ userId: 1, key: 1 }, { unique: true });
RewardPassSchema.index({ userId: 1, startedDay: 1 });
RewardPassSchema.plugin(trackChanges('monitoring'));
