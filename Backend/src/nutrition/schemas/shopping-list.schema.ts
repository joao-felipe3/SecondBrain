import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { GROCERY_AISLES, type GroceryAisle } from '../nutrition.types';

export interface ShoppingListItemData {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  aisle: GroceryAisle;
  neededQuantity: number;
  pantryDeducted: number;
  checked: boolean;
  manual: boolean;
  recipeTitles: string[];
  addedToPantry: boolean;
}

@Schema({ _id: false })
class ShoppingListItemSubdoc {
  @Prop({ required: true, trim: true, maxlength: 80 })
  id: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ required: true, min: 0, max: 100000, default: 1 })
  quantity: number;

  @Prop({ required: true, trim: true, maxlength: 32, default: 'un' })
  unit: string;

  @Prop({ required: true, enum: GROCERY_AISLES, default: 'other' })
  aisle: GroceryAisle;

  @Prop({ required: true, min: 0, max: 100000, default: 1 })
  neededQuantity: number;

  @Prop({ required: true, min: 0, max: 100000, default: 0 })
  pantryDeducted: number;

  @Prop({ default: false })
  checked: boolean;

  @Prop({ default: false })
  manual: boolean;

  @Prop({ type: [String], default: [] })
  recipeTitles: string[];

  @Prop({ default: false })
  addedToPantry: boolean;
}

/**
 * Lista de compras semanal gerada do cardápio por setor e descontando a despensa (Fase 19, item 8).
 */
@Schema({ collection: 'shopping_lists', timestamps: true })
export class ShoppingList extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 10 })
  weekStart: string;

  @Prop({ type: Date, default: () => new Date() })
  generatedAt: Date;

  @Prop({ type: [ShoppingListItemSubdoc], default: [] })
  items: ShoppingListItemData[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const ShoppingListSchema = SchemaFactory.createForClass(ShoppingList);
ShoppingListSchema.index({ userId: 1, weekStart: 1 }, { unique: true });
