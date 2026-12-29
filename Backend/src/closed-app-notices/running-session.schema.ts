import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { Types } from 'mongoose';
import { SESSION_KINDS, type SessionKind } from '../pomodoro/pomodoro-session.schema';
import type { NextSession, UltradianBreak } from './running-session.util';

/**
 * O relógio de foco ou de pausa que está correndo em um navegador. O cronômetro vive lá; aqui fica só o que é preciso
 * para avisar o fim com o app fechado. O registro existir quer dizer que ninguém avisou ainda.
 */
@Schema({ collection: 'running_sessions' })
export class RunningSession {
  _id!: Types.ObjectId;

  @Prop({ required: true })
  userId!: string;

  /** Chave sorteada por navegador: cada um tem o próprio cronômetro. */
  @Prop({ required: true })
  device!: string;

  @Prop({ type: String, required: true, enum: SESSION_KINDS })
  kind!: SessionKind;

  @Prop({ required: true })
  endsAt!: Date;

  @Prop({ type: String, default: null })
  taskId!: string | null;

  /** A inscrição de push do navegador que conta este relógio. */
  @Prop({ type: String, default: null })
  endpoint!: string | null;

  /** O relógio está num celular: é como o outro aparelho diz onde ele corre. */
  @Prop({ default: false })
  onPhone!: boolean;

  /** A pausa que começa sozinha quando este foco acaba. */
  @Prop({ type: Object, default: null })
  next!: NextSession | null;

  /** A pausa ultradiana, quando a hora dela chega antes do fim. */
  @Prop({ type: Object, default: null })
  ultradian!: UltradianBreak | null;

  /** Quando o servidor precisa olhar para este registro. */
  @Prop({ required: true, index: true })
  dueAt!: Date;

  @Prop({ required: true })
  expireAt!: Date;
}

export const RunningSessionSchema = SchemaFactory.createForClass(RunningSession);
RunningSessionSchema.index({ userId: 1, device: 1 }, { unique: true });
RunningSessionSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
