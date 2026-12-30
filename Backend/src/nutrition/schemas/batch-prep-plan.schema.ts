import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const PREP_PHASES = ['mise_en_place', 'cook', 'portion', 'store'] as const;
export type PrepPhase = (typeof PREP_PHASES)[number];

export const KITCHEN_REMINDER_KINDS = [
  'thaw',
  'pack_meal',
  'buy_missing',
  'prep_day',
  'custom',
] as const;
export type KitchenReminderKind = (typeof KITCHEN_REMINDER_KINDS)[number];

export const KITCHEN_REMINDER_STATUSES = ['pending', 'done', 'dismissed'] as const;
export type KitchenReminderStatus = (typeof KITCHEN_REMINDER_STATUSES)[number];

export interface BatchPrepStepData {
  id: string;
  order: number;
  recipeId: string | null;
  recipeTitle: string;
  phase: PrepPhase;
  instruction: string;
  estimatedMinutes: number;
  fridgePortions: number;
  freezerPortions: number;
  done: boolean;
}

export interface KitchenReminderData {
  id: string;
  kind: KitchenReminderKind;
  title: string;
  detail: string;
  remindDate: string;
  remindMinute: number;
  targetDate: string;
  status: KitchenReminderStatus;
}

@Schema({ _id: false })
class BatchPrepStepSubdoc {
  @Prop({ required: true, trim: true, maxlength: 80 })
  id: string;

  @Prop({ required: true, min: 1, max: 200 })
  order: number;

  @Prop({ type: String, default: null })
  recipeId: string | null;

  @Prop({ required: true, trim: true, maxlength: 120 })
  recipeTitle: string;

  @Prop({ required: true, enum: PREP_PHASES, default: 'cook' })
  phase: PrepPhase;

  @Prop({ required: true, trim: true, maxlength: 260 })
  instruction: string;

  @Prop({ required: true, min: 1, max: 240, default: 15 })
  estimatedMinutes: number;

  @Prop({ required: true, min: 0, max: 50, default: 0 })
  fridgePortions: number;

  @Prop({ required: true, min: 0, max: 50, default: 0 })
  freezerPortions: number;

  @Prop({ default: false })
  done: boolean;
}

@Schema({ _id: false })
class KitchenReminderSubdoc {
  @Prop({ required: true, trim: true, maxlength: 80 })
  id: string;

  @Prop({ required: true, enum: KITCHEN_REMINDER_KINDS, default: 'custom' })
  kind: KitchenReminderKind;

  @Prop({ required: true, trim: true, maxlength: 120 })
  title: string;

  @Prop({ trim: true, maxlength: 260, default: '' })
  detail: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  remindDate: string;

  @Prop({ required: true, min: 0, max: 1439, default: 20 * 60 })
  remindMinute: number;

  @Prop({ required: true, trim: true, maxlength: 10 })
  targetDate: string;

  @Prop({ required: true, enum: KITCHEN_REMINDER_STATUSES, default: 'pending' })
  status: KitchenReminderStatus;
}

/**
 * Dia de cozinhar (sequência do lote + geladeira/congelador + bloco na rotina) e
 * lembretes de logística na véspera (Fase 19, itens 10 e 11).
 */
@Schema({ collection: 'kitchen_prep_plans', timestamps: true })
export class BatchPrepPlan extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  weekStart: string;

  /** Data prevista do Dia de Cozinhar (padrão: domingo anterior à semana). */
  @Prop({ required: true, trim: true, maxlength: 10 })
  prepDate: string;

  @Prop({ required: true, min: 0, max: 1439, default: 15 * 60 })
  startMinute: number;

  @Prop({ required: true, min: 15, max: 360, default: 90 })
  durationMinutes: number;

  /** Compromisso criado na Rotina Invisível para reservar este bloco (Item 10). */
  @Prop({ type: String, default: null })
  routineCommitmentId: string | null;

  @Prop({ type: [BatchPrepStepSubdoc], default: [] })
  steps: BatchPrepStepData[];

  @Prop({ type: [KitchenReminderSubdoc], default: [] })
  reminders: KitchenReminderData[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const BatchPrepPlanSchema = SchemaFactory.createForClass(BatchPrepPlan);
BatchPrepPlanSchema.index({ userId: 1, weekStart: 1 }, { unique: true });
