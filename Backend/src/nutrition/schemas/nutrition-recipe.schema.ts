import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  GROCERY_AISLES,
  MEAL_TYPES,
  type GroceryAisle,
  type MealType,
  type RecipeIngredient,
} from '../nutrition.types';

@Schema({ _id: false })
class RecipeIngredientSubdoc {
  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ required: true, min: 0, max: 100000, default: 1 })
  quantity: number;

  @Prop({ required: true, trim: true, maxlength: 32, default: 'un' })
  unit: string;

  @Prop({ required: true, enum: GROCERY_AISLES, default: 'other' })
  aisle: GroceryAisle;

  @Prop({ default: false })
  optional?: boolean;
}

/**
 * Receita ou refeição reutilizável (Fase 19, itens 6 e 7).
 * Guarda ingredientes estruturados por setor, rendimento, custo, validade, congelamento e portabilidade.
 */
@Schema({ collection: 'nutrition_recipes', timestamps: true })
export class NutritionRecipe extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  title: string;

  @Prop({ trim: true, maxlength: 400, default: '' })
  description: string;

  @Prop({ type: [String], enum: MEAL_TYPES, default: ['any'] })
  mealTypes: MealType[];

  @Prop({ type: [RecipeIngredientSubdoc], default: [] })
  ingredients: RecipeIngredient[];

  @Prop({ required: true, min: 1, max: 50, default: 2 })
  servings: number;

  @Prop({ required: true, min: 1, max: 480, default: 20 })
  prepMinutes: number;

  @Prop({ type: Number, min: 0, max: 10000, default: null })
  estimatedCostBrl: number | null;

  /** Validade estimada na geladeira (dias). */
  @Prop({ type: Number, min: 1, max: 30, default: null })
  shelfLifeDays: number | null;

  /** Validade estimada no congelador (dias). */
  @Prop({ type: Number, min: 1, max: 365, default: null })
  freezerDays: number | null;

  @Prop({ default: false })
  canFreeze: boolean;

  /** Pode ser levada como marmita ou comida fora de casa. */
  @Prop({ default: true })
  portable: boolean;

  @Prop({ default: false })
  needsReheat: boolean;

  /** Opção rápida, pronta ou de rua ideal como Plano B (Item 6). */
  @Prop({ default: false })
  isPlanB: boolean;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ trim: true, maxlength: 4000, default: '' })
  instructions: string;

  @Prop({ default: false })
  archived: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export const NutritionRecipeSchema = SchemaFactory.createForClass(NutritionRecipe);
NutritionRecipeSchema.index({ userId: 1, archived: 1, updatedAt: -1 });
