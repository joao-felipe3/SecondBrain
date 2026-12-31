import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { GROCERY_AISLES, type GroceryAisle } from '../nutrition.types';

export const PANTRY_STATUSES = ['in_stock', 'low', 'out'] as const;
export type PantryStatus = (typeof PANTRY_STATUSES)[number];

export const PANTRY_LOCATIONS = ['pantry', 'fridge', 'freezer'] as const;
export type PantryLocation = (typeof PANTRY_LOCATIONS)[number];

/**
 * Item da Despensa simples (Fase 19, item 9).
 * Registra o que tem, o que está acabando e o que vence logo.
 */
@Schema({ collection: 'pantry_items', timestamps: true })
export class PantryItem extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ required: true, min: 0, max: 100000, default: 1 })
  quantity: number;

  @Prop({ required: true, trim: true, maxlength: 32, default: 'un' })
  unit: string;

  @Prop({ required: true, enum: GROCERY_AISLES, default: 'pantry' })
  aisle: GroceryAisle;

  @Prop({ required: true, enum: PANTRY_STATUSES, default: 'in_stock' })
  status: PantryStatus;

  @Prop({ required: true, enum: PANTRY_LOCATIONS, default: 'pantry' })
  storageLocation: PantryLocation;

  /** Data de validade (AAAA-MM-DD), opcional. */
  @Prop({ type: String, trim: true, maxlength: 10, default: null })
  expiresOn: string | null;

  @Prop({ trim: true, maxlength: 200, default: '' })
  notes: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PantryItemSchema = SchemaFactory.createForClass(PantryItem);
PantryItemSchema.index({ userId: 1, aisle: 1, name: 1 });
