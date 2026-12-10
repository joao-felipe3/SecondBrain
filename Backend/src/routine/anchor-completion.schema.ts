import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/** O toque do usuário numa âncora num dia. Um por âncora e dia; tocar de novo não muda o horário do primeiro toque. */
@Schema({ collection: 'anchor_completions', timestamps: true })
export class AnchorCompletion extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  /** Id do bloco da rotina, ou `manual:...` numa âncora avulsa. */
  @Prop({ required: true })
  blockId: string;

  /** Dia local (AAAA-MM-DD) da âncora. */
  @Prop({ required: true })
  day: string;

  @Prop({ required: true })
  completedAt: Date;

  /** Nome de uma âncora avulsa. */
  @Prop({ type: String, default: null, maxlength: 80 })
  label: string | null;
}

export const AnchorCompletionSchema = SchemaFactory.createForClass(AnchorCompletion);
AnchorCompletionSchema.index({ userId: 1, blockId: 1, day: 1 }, { unique: true });
