import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  MEAL_CHOICES,
  MEAL_LOCATIONS,
  MEAL_SLOT_STATUSES,
  type MealChoice,
  type MealLocation,
  type MealPlanSlotData,
  type MealSlotStatus,
} from '../nutrition.types';

@Schema({ _id: false })
class MealPlanSlotSubdoc {
  @Prop({ required: true, trim: true, maxlength: 64 })
  id: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  date: string;

  @Prop({ required: true, min: 0, max: 6 })
  dayOfWeek: number;

  @Prop({ required: true, trim: true, maxlength: 32 })
  slotKey: string;

  @Prop({ required: true, trim: true, maxlength: 60 })
  label: string;

  @Prop({ required: true, min: 0, max: 1439 })
  plannedMinute: number;

  @Prop({ required: true, enum: MEAL_LOCATIONS, default: 'home' })
  location: MealLocation;

  @Prop({ required: true, min: 5, max: 180, default: 30 })
  availableMinutes: number;

  @Prop({ default: true })
  canReheat: boolean;

  @Prop({ type: String, maxlength: 140, default: null })
  routineHint: string | null;

  @Prop({ type: String, default: null })
  recipeId: string | null;

  @Prop({ trim: true, maxlength: 140, default: '' })
  mealTitle: string;

  @Prop({ required: true, min: 0.25, max: 20, default: 1 })
  servings: number;

  @Prop({ type: String, default: null })
  planBRecipeId: string | null;

  @Prop({ trim: true, maxlength: 140, default: '' })
  planBTitle: string;

  @Prop({ required: true, enum: MEAL_CHOICES, default: 'primary' })
  activeChoice: MealChoice;

  @Prop({ required: true, enum: MEAL_SLOT_STATUSES, default: 'planned' })
  status: MealSlotStatus;

  @Prop({ trim: true, maxlength: 300, default: '' })
  notes: string;
}

/**
 * Cardápio da semana ou cardápio salvo reutilizável (Fase 19, itens 5, 6 e 12).
 * Montado sobre a Rotina Invisível, com Plano B em 1 toque e sem cobrança nem perda de HP.
 */
@Schema({ collection: 'nutrition_meal_plans', timestamps: true })
export class WeeklyMealPlan extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  /** Segunda-feira da semana (AAAA-MM-DD). Para templates, usa a semana de origem. */
  @Prop({ required: true, trim: true, maxlength: 10 })
  weekStart: string;

  @Prop({ default: false })
  isTemplate: boolean;

  @Prop({ type: String, trim: true, maxlength: 100, default: null })
  templateName: string | null;

  @Prop({ trim: true, maxlength: 500, default: '' })
  notes: string;

  @Prop({ type: Date, default: null })
  routineSyncedAt: Date | null;

  @Prop({ type: [MealPlanSlotSubdoc], default: [] })
  slots: MealPlanSlotData[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const WeeklyMealPlanSchema = SchemaFactory.createForClass(WeeklyMealPlan);
WeeklyMealPlanSchema.index({ userId: 1, isTemplate: 1, weekStart: 1 });
