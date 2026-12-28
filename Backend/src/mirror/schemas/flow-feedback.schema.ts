import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { FLOW_VERDICTS, type FlowVerdict } from '../rules/flow-leveling.util';

/**
 * Correção rápida da pessoa ("foi fácil / na medida / foi difícil") após concluir uma tarefa (Fase 16, itens 18 e 21).
 * `forgotten: true` zera o aprendizado sem apagar o histórico bruto.
 */
@Schema({ collection: 'flow_feedback', timestamps: true })
export class FlowFeedback extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  @Prop({ type: String, default: null })
  taskName!: string | null;

  @Prop({ type: String, default: null })
  projectId!: string | null;

  @Prop({ type: Number, default: null })
  difficulty!: number | null;

  @Prop({ type: Number, default: null })
  pomodorosPlanned!: number | null;

  @Prop({ type: String, enum: FLOW_VERDICTS, required: true })
  verdict!: FlowVerdict;

  /** Dia local (AAAA-MM-DD) da resposta. */
  @Prop({ type: String, required: true })
  day!: string;

  @Prop({ type: Date, required: true })
  occurredAt!: Date;

  @Prop({ type: Boolean, default: false })
  forgotten!: boolean;
}

export const FlowFeedbackSchema = SchemaFactory.createForClass(FlowFeedback);
FlowFeedbackSchema.index({ userId: 1, occurredAt: -1 });
FlowFeedbackSchema.index({ userId: 1, taskId: 1, day: 1 }, { unique: true });
