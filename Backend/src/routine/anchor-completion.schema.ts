import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/** A resposta do usuário a uma âncora num dia (aconteceu ou pulei). Uma por âncora e dia; tocar de novo não muda a primeira. */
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

  /** A refeição foi pulada: fica respondida, sem Combo. */
  @Prop({ default: false })
  skipped: boolean;

  /** Tocada muito depois do horário: vale como feita, sem Combo. */
  @Prop({ default: false })
  late: boolean;
}

export const AnchorCompletionSchema = SchemaFactory.createForClass(AnchorCompletion);
AnchorCompletionSchema.index({ userId: 1, blockId: 1, day: 1 }, { unique: true });
