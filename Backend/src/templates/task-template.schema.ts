import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type TemplateKind = 'task' | 'habit' | 'project';

/** Campos de uma tarefa que o modelo repete: só o que faz sentido copiar para uma tarefa nova. */
export interface TemplateFields {
  name: string;
  priority: number | null;
  difficulty: number | null;
  pomodorosPlanned: number | null;
  /** Projeto de origem (opcional: o modelo é global; se o projeto sumir, é ignorado). */
  projectId: string | null;
  checklist: string[];
  /** Texto da tarefa (opcional). */
  description?: string;
  /** Só nos modelos de hábito: a regra de repetição, a meta semanal e a categoria. */
  recurringRule?: {
    frequency: HabitFrequency;
    interval: number;
    daysOfWeek?: number[];
    timesPerWeek?: number;
  };
  target?: number;
  category?: HabitCategory;
}

export type HabitFrequency = 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthly' | 'weekly-goal';
export type HabitCategory = 'health' | 'productivity' | 'learning' | 'fitness' | 'mindfulness' | 'other';

@Schema({ collection: 'task_templates', timestamps: true })
export class TaskTemplate extends Document {
  @Prop({ required: true })
  userId: string;

  /** Nome do modelo (o que aparece na lista), não o nome da tarefa. */
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, enum: ['task', 'habit', 'project'], default: 'task' })
  kind: TemplateKind;

  @Prop({ type: Object, required: true })
  fields: TemplateFields;

  createdAt?: Date;
  updatedAt?: Date;
}

export const TaskTemplateSchema = SchemaFactory.createForClass(TaskTemplate);
TaskTemplateSchema.index({ userId: 1, createdAt: 1 });
