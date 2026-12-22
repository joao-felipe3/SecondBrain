import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { ROUTINE_KINDS, type RoutineKind } from './routine.util';

/**
 * Um compromisso da Rotina Invisível (Fase 9): sono, refeição, deslocamento, aula, trabalho, treino. Entidade própria,
 * não tarefa recorrente: não gera XP, instâncias nem ruído nas listas. A repetição é semanal, com exceções por dia.
 */
@Schema({ collection: 'routine_blocks', timestamps: true })
export class RoutineBlock extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  name: string;

  @Prop({ required: true, enum: ROUTINE_KINDS, default: 'other' })
  kind: RoutineKind;

  /** 0 (domingo) a 6 (sábado). */
  @Prop({ type: [Number], default: [] })
  daysOfWeek: number[];

  /** Minutos desde a meia-noite (0 a 1439). */
  @Prop({ required: true, min: 0, max: 1439 })
  startMinute: number;

  @Prop({ required: true, min: 5, max: 1440 })
  durationMinutes: number;

  /** Evento forte da rotina que destrava tarefas ancoradas (Fatia 2). */
  @Prop({ default: false })
  isAnchor: boolean;

  /** Quanto o bloco tira da Energia do dia (0 a 100); entra na reserva do `/day` (Fase 14). */
  @Prop({ type: Number, default: null })
  energyCost: number | null;

  /** Dias (AAAA-MM-DD) em que a ocorrência que começa neles não acontece. */
  @Prop({ type: [String], default: [] })
  exceptions: string[];

  /** De qual modelo pronto veio (só para o usuário saber). */
  @Prop({ type: String, default: null })
  templateId: string | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RoutineBlockSchema = SchemaFactory.createForClass(RoutineBlock);
RoutineBlockSchema.index({ userId: 1, startMinute: 1 });
