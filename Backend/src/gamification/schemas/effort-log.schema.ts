import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { EffortTaskKind } from '../rules/effort.util';

/** `done`: a tarefa concluída naquele dia; `nudge`: um toque de "mais leve" ou "mais pesada" na previsão. */
export type EffortLogType = 'done' | 'nudge';

/** Esforço percebido de uma tarefa (Fase 14, itens 16 a 19): a base do que a estimativa aprende. */
@Schema({ collection: 'effort_logs', timestamps: true })
export class EffortLog extends Document {
  @Prop({ type: String, required: true })
  userId: string;

  @Prop({ type: String, required: true })
  taskId: string;

  @Prop({ type: String, required: true, enum: ['done', 'nudge'] })
  type: EffortLogType;

  /** Dia local (AAAA-MM-DD) e bloco de 6 h em que aconteceu. */
  @Prop({ type: String, required: true })
  day: string;

  @Prop({ type: Number, required: true, min: 0, max: 3 })
  period: number;

  @Prop({ type: String, required: true, enum: ['quest', 'upkeep'] })
  taskKind: EffortTaskKind;

  @Prop({ type: Number, default: null })
  difficulty: number | null;

  @Prop({ type: [String], default: [] })
  tags: string[];

  /** Tempo de foco no dia; sem nenhum foco registrado na tarefa, o planejado. */
  @Prop({ type: Number, required: true })
  minutes: number;

  @Prop({ type: Number, default: 0 })
  plannedMinutes: number;

  /** O que o app previu. */
  @Prop({ type: Number, required: true })
  estimate: number;

  /** A resposta da pessoa (1 a 10); nulo enquanto não respondeu. */
  @Prop({ type: Number, default: null, min: 1, max: 10 })
  rpe: number | null;

  /** Quanto a tarefa tirou da Energia, e quando essa conta foi feita. */
  @Prop({ type: Number, default: 0 })
  cost: number;

  @Prop({ type: Date, default: null })
  chargedAt: Date | null;

  @Prop({ type: Date, default: null })
  askedAt: Date | null;

  @Prop({ type: Date, required: true })
  occurredAt: Date;
}

export const EffortLogSchema = SchemaFactory.createForClass(EffortLog);
EffortLogSchema.index({ userId: 1, occurredAt: -1 });
// concluir de novo no mesmo dia não vira outra tarefa feita
EffortLogSchema.index(
  { userId: 1, taskId: 1, day: 1 },
  { unique: true, partialFilterExpression: { type: 'done' } },
);
