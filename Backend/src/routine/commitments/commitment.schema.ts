import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';

/**
 * Compromisso de data única ("dentista, terça às 14h", Fase 17B, item 3). Não é tarefa: não vence, não rende XP e não se
 * conclui. O dia e o horário são os do relógio de parede, como na rotina.
 */
@Schema({ collection: 'commitments', timestamps: true })
export class Commitment extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  name: string;

  /** Dia local (AAAA-MM-DD) em que começa. */
  @Prop({ required: true })
  date: string;

  /** Minutos desde a meia-noite (0 a 1439). */
  @Prop({ required: true, min: 0, max: 1439 })
  startMinute: number;

  /** Pode passar da meia-noite. */
  @Prop({ required: true, min: 5, max: 1440 })
  durationMinutes: number;
}

export const CommitmentSchema = SchemaFactory.createForClass(Commitment);
CommitmentSchema.index({ userId: 1, date: 1, startMinute: 1 });
CommitmentSchema.plugin(trackChanges('commitment'));
