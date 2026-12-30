import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  MEAL_TYPES,
  type LoggedFoodItemData,
  type MacroTotals,
  type MealType,
  type MicronutrientTotals,
} from '../nutrition.types';

/**
 * Registro alimentar real do dia (Fase 19, itens 13, 15, 16, 17, 18 e 19).
 * Dia sem registros é tratado como "sem dado", nunca como zero nem falha.
 */
@Schema({ collection: 'nutrition_meal_logs', timestamps: true })
export class NutritionMealLog extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  date: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  weekStart: string;

  @Prop({ type: String, default: null })
  slotId: string | null;

  @Prop({ required: true, enum: MEAL_TYPES, default: 'any' })
  mealType: MealType;

  @Prop({ required: true, trim: true, maxlength: 140 })
  title: string;

  @Prop({ default: false })
  fromPlannedSlot: boolean;

  @Prop({ required: true, min: 0.25, max: 5, default: 1 })
  portionMultiplier: number;

  @Prop({ type: [Object], default: [] })
  items: LoggedFoodItemData[];

  @Prop({ type: Object, required: true })
  totals: MacroTotals;

  @Prop({ type: Object, required: true })
  microTotals: MicronutrientTotals;

  @Prop({ trim: true, maxlength: 300, default: '' })
  notes: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const NutritionMealLogSchema = SchemaFactory.createForClass(NutritionMealLog);
NutritionMealLogSchema.index({ userId: 1, date: -1 });
NutritionMealLogSchema.index({ userId: 1, weekStart: 1 });
