import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { REPEAT_UNITS, type CommitmentRepeat } from './commitment-repeat.util';

export const COMMITMENT_LIMITS = {
  place: 120,
  note: 500,
  every: 99,
  /** Uma semana. */
  noticeMinutes: 7 * 1440,
  exceptions: 1000,
} as const;

/**
 * Compromisso com hora ("dentista, terça às 14h", Fase 17B, item 3). Não é tarefa: não vence, não rende XP e não se
 * conclui. O dia e o horário são os do relógio de parede, como na rotina. O que se repete é um registro só, e as
 * ocorrências saem da conta em `commitment-repeat.util.ts`.
 */
@Schema({ collection: 'commitments', timestamps: true })
export class Commitment extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  name: string;

  /** Dia local (AAAA-MM-DD) em que começa; numa série, o primeiro. */
  @Prop({ required: true })
  date: string;

  /** Minutos desde a meia-noite (0 a 1439). */
  @Prop({ required: true, min: 0, max: 1439 })
  startMinute: number;

  /** Pode passar da meia-noite. */
  @Prop({ required: true, min: 5, max: 1440 })
  durationMinutes: number;

  @Prop({ type: String, default: null, maxlength: COMMITMENT_LIMITS.place })
  place: string | null;

  @Prop({ type: String, default: null, maxlength: COMMITMENT_LIMITS.note })
  note: string | null;

  /** Quantos minutos antes avisar; `null`: não avisa. */
  @Prop({ type: Number, default: null, min: 0, max: COMMITMENT_LIMITS.noticeMinutes })
  noticeMinutes: number | null;

  @Prop({
    type: {
      _id: false,
      unit: { type: String, enum: REPEAT_UNITS, required: true },
      every: { type: Number, required: true, min: 1, max: COMMITMENT_LIMITS.every },
      day: { type: Number, required: true, min: 1, max: 31 },
      until: { type: String, default: null },
    },
    default: null,
  })
  repeat: CommitmentRepeat | null;

  /** Dias (AAAA-MM-DD) da série que foram apagados ou mudados à parte. */
  @Prop({ type: [String], default: [] })
  exceptions: string[];

  updatedAt?: Date;
}

export const CommitmentSchema = SchemaFactory.createForClass(Commitment);
CommitmentSchema.index({ userId: 1, date: 1, startMinute: 1 });
CommitmentSchema.plugin(trackChanges('commitment'));
