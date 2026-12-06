import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../shared/live/change-feed';

export const SESSION_KINDS = ['focus', 'short-break', 'long-break', 'sprint'] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

/** Por que a pessoa trocou de tarefa no meio de uma sessão (item 19). */
export const SWITCH_REASONS = [
  'real-urgency',
  'blocked',
  'energy-dropped',
  'external-interruption',
] as const;
export type SwitchReason = (typeof SWITCH_REASONS)[number];

@Schema({ collection: 'pomodoro_sessions', timestamps: true })
export class PomodoroSession extends Document {
  @Prop({ required: true })
  userId: string;

  /** Tarefa em foco (vazio nas pausas). */
  @Prop({ type: String, default: null })
  taskId: string | null;

  @Prop({ required: true, enum: SESSION_KINDS })
  kind: SessionKind;

  @Prop({ required: true })
  plannedSeconds: number;

  @Prop({ required: true })
  actualSeconds: number;

  /** Chegou ao fim do tempo previsto (não foi interrompida nem pulada). */
  @Prop({ required: true })
  completed: boolean;

  @Prop({ type: String, enum: [...SWITCH_REASONS, null], default: null })
  switchReason: SwitchReason | null;

  @Prop({ required: true })
  startedAt: Date;

  @Prop({ required: true })
  endedAt: Date;

  createdAt?: Date;
}

export const PomodoroSessionSchema = SchemaFactory.createForClass(PomodoroSession);
PomodoroSessionSchema.index({ userId: 1, startedAt: -1 });
PomodoroSessionSchema.index({ userId: 1, taskId: 1, startedAt: -1 });

// avisa as visões ao vivo e o cache das leituras a cada gravação (Fase 7, Onda C)
PomodoroSessionSchema.plugin(trackChanges('pomodoro'));
