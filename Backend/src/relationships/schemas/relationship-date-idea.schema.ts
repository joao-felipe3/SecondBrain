import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

export type RelationshipDateIdeaDocument = HydratedDocument<RelationshipDateIdea>;
export type DateCostLevel = 'free' | 'low' | 'medium' | 'high';
export type DateWeatherFit = 'indoor' | 'outdoor' | 'any';
export type DateEnergyRequired = 'low' | 'medium' | 'high';

/**
 * Banco de encontros cifrado (Fase 20, Itens 22–24).
 * Campos estruturais permitem filtros leves; título, notas e detalhes de reserva ficam cifrados.
 */
@Schema({ collection: 'relationship_date_ideas', timestamps: true })
export class RelationshipDateIdea {
  @Prop({ required: true, index: true })
  userId!: string;

  @Prop({ required: true, index: true })
  personId!: string;

  @Prop({ type: Boolean, default: false })
  tried!: boolean;

  @Prop({ type: Boolean, default: false })
  wantToRepeat!: boolean;

  @Prop({ type: String, enum: ['free', 'low', 'medium', 'high'], default: 'low' })
  costLevel!: DateCostLevel;

  @Prop({ type: String, enum: ['indoor', 'outdoor', 'any'], default: 'any' })
  weather!: DateWeatherFit;

  @Prop({ type: String, enum: ['low', 'medium', 'high'], default: 'medium' })
  energyRequired!: DateEnergyRequired;

  @Prop({ type: Number, default: 120 })
  durationMinutes!: number;

  @Prop({ type: Object, required: true })
  encryptedPayload!: EncryptedEnvelope;
}

export const RelationshipDateIdeaSchema = SchemaFactory.createForClass(RelationshipDateIdea);
RelationshipDateIdeaSchema.index({ userId: 1, personId: 1, tried: 1, createdAt: -1 });
