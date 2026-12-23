import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { PROGRESS_SOURCES, type ProgressSource } from '../rules/progress-sources';

/** Regra que a pessoa ligou: o que esta fonte vir nesta tarefa é registrado sem perguntar (Fase 15A, item 6). */
@Schema({ collection: 'progress_auto_rules', timestamps: true })
export class AutoRule extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  @Prop({ type: String, enum: PROGRESS_SOURCES, required: true })
  source!: ProgressSource;
}

export const AutoRuleSchema = SchemaFactory.createForClass(AutoRule);
AutoRuleSchema.index({ userId: 1, taskId: 1, source: 1 }, { unique: true });
AutoRuleSchema.plugin(trackChanges('progress'));
