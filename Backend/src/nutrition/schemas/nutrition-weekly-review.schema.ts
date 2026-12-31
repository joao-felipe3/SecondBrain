import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const WEEKLY_HEALTH_BLOCKERS = [
  'planning',
  'shopping',
  'cooking',
  'outside_home',
  'training_fit',
  'recovery',
] as const;
export type WeeklyHealthBlocker = (typeof WEEKLY_HEALTH_BLOCKERS)[number];

/**
 * Revisão da semana em 5 minutos (Fase 19, item 34):
 * identifica o que atrapalhou (planejar, comprar, cozinhar ou manter fora de casa) e define 1 ajuste concreto.
 */
@Schema({ collection: 'nutrition_weekly_reviews', timestamps: true })
export class NutritionWeeklyReview extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  /** Segunda-feira da semana revisada (`YYYY-MM-DD`). */
  @Prop({ required: true, trim: true })
  weekStart: string;

  @Prop({ type: [String], default: [] })
  blockers: WeeklyHealthBlocker[];

  @Prop({ trim: true, maxlength: 400, default: '' })
  whatWorked: string;

  /** Um único ajuste concreto e realista para a semana seguinte. */
  @Prop({ required: true, trim: true, maxlength: 300 })
  oneAdjustment: string;

  @Prop({ type: Date, default: () => new Date() })
  completedAt: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export const NutritionWeeklyReviewSchema = SchemaFactory.createForClass(NutritionWeeklyReview);
NutritionWeeklyReviewSchema.index({ userId: 1, weekStart: 1 }, { unique: true });
