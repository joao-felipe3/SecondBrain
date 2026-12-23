import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AiSpendDayDocument = HydratedDocument<AiSpendDay>;

/** Quanto a IA gastou num dia (UTC), somando todos os modelos. No banco para reiniciar o servidor não zerar a conta. */
@Schema({ collection: 'ai_spend_days' })
export class AiSpendDay {
  @Prop({ type: String, required: true, unique: true })
  day!: string;

  @Prop({ type: Number, default: 0 })
  usd!: number;

  @Prop({ type: Number, default: 0 })
  calls!: number;

  /** O alerta de teto atingido já saiu hoje? */
  @Prop({ type: Boolean, default: false })
  announced!: boolean;
}

export const AiSpendDaySchema = SchemaFactory.createForClass(AiSpendDay);
