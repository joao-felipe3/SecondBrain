import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/** Limites do cadastro de recompensas (item 6). */
export const REWARD_LIMITS = {
  maxPerUser: 50,
  nameMax: 60,
  descriptionMax: 200,
  priceMin: 1,
  priceMax: 100_000,
  /** 0 = sem limite por semana. */
  weeklyLimitMax: 50,
} as const;

/**
 * Recompensa real que o usuário define (ex.: "episódio da série", "café especial") e compra com moedas na loja. As
 * compras ficam no razão (`reward-redeemed`, com nome e preço guardados), então apagar uma recompensa não apaga o
 * histórico.
 */
@Schema({ collection: 'game_rewards', timestamps: true })
export class GameReward extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, maxlength: REWARD_LIMITS.nameMax })
  name: string;

  @Prop({ default: '', maxlength: REWARD_LIMITS.descriptionMax })
  description: string;

  /** Preço em moedas. */
  @Prop({ required: true, min: REWARD_LIMITS.priceMin, max: REWARD_LIMITS.priceMax })
  price: number;

  /** Quantas vezes dá para comprar por semana (0 = sem limite). */
  @Prop({ default: 0, min: 0, max: REWARD_LIMITS.weeklyLimitMax })
  weeklyLimit: number;

  /** Desativada some da loja, mas continua no cadastro. */
  @Prop({ default: true })
  active: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export const GameRewardSchema = SchemaFactory.createForClass(GameReward);
GameRewardSchema.index({ userId: 1, createdAt: 1 });
