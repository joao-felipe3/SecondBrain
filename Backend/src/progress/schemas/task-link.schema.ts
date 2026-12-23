import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { LINK_KINDS, type LinkKind } from '../rules/link.util';

/** Onde o trabalho de uma tarefa acontece (Fase 15, item 1). Só existe depois que a pessoa confirma. */
@Schema({ collection: 'progress_task_links', timestamps: true })
export class TaskLink extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  @Prop({ type: String, enum: LINK_KINDS, required: true })
  kind!: LinkKind;

  @Prop({ type: String, required: true, maxlength: 400 })
  value!: string;

  /** Só em `repo`: vazio vale para qualquer branch. */
  @Prop({ type: String, default: '', maxlength: 200 })
  branch!: string;

  /** Nome para mostrar quando o valor é um id (bloco da rotina). */
  @Prop({ type: String, default: null, maxlength: 120 })
  label!: string | null;

  createdAt!: Date;
}

export const TaskLinkSchema = SchemaFactory.createForClass(TaskLink);
TaskLinkSchema.index({ userId: 1, taskId: 1, kind: 1, value: 1, branch: 1 }, { unique: true });
TaskLinkSchema.index({ userId: 1, kind: 1, value: 1 });
TaskLinkSchema.plugin(trackChanges('progress'));
