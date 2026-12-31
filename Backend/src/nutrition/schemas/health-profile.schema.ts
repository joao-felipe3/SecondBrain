import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  HEALTH_GOALS,
  MEAL_LOCATIONS,
  type DefaultMealSlot,
  type HealthGoal,
  type HealthPrivacySettings,
  type NutritionTargetSettings,
} from '../nutrition.types';

@Schema({ _id: false })
class DefaultMealSlotSubdoc {
  @Prop({ required: true, trim: true, maxlength: 32 })
  slotKey: string;

  @Prop({ required: true, trim: true, maxlength: 60 })
  label: string;

  @Prop({ required: true, min: 0, max: 1439 })
  minuteOfDay: number;

  @Prop({ required: true, enum: MEAL_LOCATIONS, default: 'home' })
  defaultLocation: string;

  @Prop({ default: true })
  defaultCanReheat: boolean;

  @Prop({ required: true, min: 5, max: 180, default: 30 })
  defaultDurationMinutes: number;
}

@Schema({ _id: false })
class HealthPrivacySubdoc {
  @Prop({ default: false })
  allowHealthAi: boolean;
}

/**
 * Perfil de treino e alimentação (Fase 19, itens 1, 4 e 36).
 * As metas são sempre da pessoa ou do profissional; o app nunca cria nem reduz metas sozinho.
 */
@Schema({ collection: 'health_profiles', timestamps: true })
export class HealthProfile extends Document {
  @Prop({ required: true, unique: true, index: true })
  userId: string;

  @Prop({ required: true, enum: HEALTH_GOALS, default: 'maintain' })
  goal: HealthGoal;

  @Prop({ trim: true, maxlength: 240, default: '' })
  goalNote: string;

  @Prop({ type: [String], default: [] })
  allergies: string[];

  @Prop({ type: [String], default: [] })
  restrictions: string[];

  @Prop({ type: [String], default: [] })
  dislikes: string[];

  @Prop({ type: [String], default: [] })
  equipment: string[];

  /** 0 (domingo) a 6 (sábado). */
  @Prop({ type: [Number], default: [1, 3, 5] })
  trainingDays: number[];

  @Prop({ type: [DefaultMealSlotSubdoc], default: [] })
  defaultMealSlots: DefaultMealSlot[];

  @Prop({ type: HealthPrivacySubdoc, default: () => ({ allowHealthAi: false }) })
  privacy: HealthPrivacySettings;

  /** Modo sem números: usar cardápio, compras e treino sem ver calorias, peso nem custos numéricos. */
  @Prop({ default: false })
  numberlessMode: boolean;

  /** Lembrete de medidas corporais opcionais — sempre desligado por padrão (Item 35). */
  @Prop({ default: false })
  measurementRemindersEnabled: boolean;

  /** Metas em faixas (calorias e macros) com data de início e opção treino vs. descanso (Itens 2 e 3). */
  @Prop({ type: Object, default: null })
  nutritionTargets: NutritionTargetSettings | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const HealthProfileSchema = SchemaFactory.createForClass(HealthProfile);
