import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import type { MomentFacts } from '../rules/moment-facts.util';

export const TASK_HISTORY_TYPES = ['postponed', 'moved', 'completed'] as const;
export type TaskHistoryType = (typeof TASK_HISTORY_TYPES)[number];

/** O que aconteceu com uma tarefa e quando (Fase 15B, item 12). A tarefa em si só guarda o total de adiamentos. */
@Schema({ collection: 'task_history', timestamps: true })
export class TaskHistory extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  @Prop({ type: String, enum: TASK_HISTORY_TYPES, required: true })
  type!: TaskHistoryType;

  @Prop({ type: Date, required: true })
  at!: Date;

  /** Adiamento: o prazo antigo e o novo (ISO). Mudança de coluna: o estado antigo e o novo. */
  @Prop({ type: String, default: null })
  from!: string | null;

  @Prop({ type: String, default: null })
  to!: string | null;

  /** Adiamento e conclusão: em que situação aconteceu. É o que os padrões comparam (itens 15 e 21). */
  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  facts!: MomentFacts | null;
}

export const TaskHistorySchema = SchemaFactory.createForClass(TaskHistory);
TaskHistorySchema.index({ userId: 1, taskId: 1, at: 1 });
TaskHistorySchema.index({ userId: 1, type: 1, at: -1 });
