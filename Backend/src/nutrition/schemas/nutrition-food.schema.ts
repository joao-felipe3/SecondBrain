import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  FOOD_SOURCES,
  type FoodSource,
  type HouseholdMeasure,
  type MacroTotals,
  type MicronutrientTotals,
} from '../nutrition.types';

/**
 * Alimentos personalizados ou produtos de código de barras corrigidos manualmente (Fase 19, itens 14 e 15).
 */
@Schema({ collection: 'nutrition_foods', timestamps: true })
export class NutritionFood extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 140 })
  name: string;

  @Prop({ trim: true, maxlength: 60, default: 'Personalizado' })
  category: string;

  @Prop({ type: String, trim: true, maxlength: 32, default: null })
  barcode: string | null;

  @Prop({ required: true, enum: FOOD_SOURCES, default: 'manual' })
  source: FoodSource;

  @Prop({ trim: true, maxlength: 160, default: 'Cadastro manual' })
  sourceAttribution: string;

  @Prop({ default: false })
  reliableMicronutrients: boolean;

  @Prop({ type: Object, required: true })
  per100g: MacroTotals;

  @Prop({ type: Object, required: true })
  microsPer100g: MicronutrientTotals;

  @Prop({ type: [Object], default: [] })
  householdMeasures: HouseholdMeasure[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const NutritionFoodSchema = SchemaFactory.createForClass(NutritionFood);
NutritionFoodSchema.index({ userId: 1, name: 1 });
NutritionFoodSchema.index({ userId: 1, barcode: 1 });
