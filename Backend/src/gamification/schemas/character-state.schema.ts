import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { REWARD_TUNING } from '../rules/reward-rules.util';
import { trackChanges } from '../../shared/live/change-feed';

/**
 * Projeção do personagem: um documento por usuário, recalculável dobrando o razão (`rebuild`). Guarda só totais e o
 * que não vem do razão (fuso do cliente, último check-in). O snapshot da API é montado a partir daqui.
 */
@Schema({ collection: 'character_state', timestamps: true })
export class CharacterState extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ default: 0 })
  xp: number;

  @Prop({ default: 0 })
  coins: number;

  @Prop({ default: REWARD_TUNING.maxHp })
  hp: number;

  @Prop({ default: REWARD_TUNING.maxHp })
  maxHp: number;

  /** Lançamentos já dobrados. */
  @Prop({ default: 0 })
  entries: number;

  /** `Date#getTimezoneOffset()` do cliente (Brasil = 180); define o dia local das regras. */
  @Prop({ default: 0 })
  tzOffsetMinutes: number;

  /** Dados extras das ondas seguintes (check-in, streak, conquistas...). */
  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  extra: Record<string, unknown>;

  createdAt?: Date;
  updatedAt?: Date;
}

export const CharacterStateSchema = SchemaFactory.createForClass(CharacterState);
CharacterStateSchema.index({ userId: 1 }, { unique: true });

// avisa as visões ao vivo e o cache das leituras a cada gravação (Fase 7, Onda C)
CharacterStateSchema.plugin(trackChanges('game'));
