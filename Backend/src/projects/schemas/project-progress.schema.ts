import { SchemaFactory, Prop, Schema } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

/** `academy`: estudo na Academia que não tem uma tarefa aberta para receber o tempo (Fase 18, item 29). */
export const PROGRESS_SOURCES = ['manual', 'pomodoro', 'completion', 'academy'] as const;
export type ProgressSource = (typeof PROGRESS_SOURCES)[number];

export type ProjectProgressDocument = ProjectProgress & Document;

@Schema({ timestamps: true })
export class ProjectProgress {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Project' })
  projectId!: Types.ObjectId;

  @Prop({ required: true, type: Date })
  date!: Date;

  @Prop({ required: true, min: 0 })
  completedHours!: number;

  @Prop({ required: true, min: 0 })
  plannedValue!: number;

  @Prop({
    required: false,
    enum: PROGRESS_SOURCES,
    default: 'manual',
  })
  source?: ProgressSource;

  @Prop({ required: false, type: Types.ObjectId, ref: 'Task' })
  taskId?: Types.ObjectId;

  /** Pacote da WBS de uma sessão registrada à mão ou na Academia (conta como trabalho feito do pacote) */
  @Prop({ required: false, type: String })
  wbsNodeId?: string;

  @Prop({ required: false, type: String, maxlength: 200 })
  note?: string;
}

export const ProjectProgressSchema = SchemaFactory.createForClass(ProjectProgress);

ProjectProgressSchema.index({ projectId: 1, date: 1 });
ProjectProgressSchema.index({ projectId: 1, createdAt: -1 });
