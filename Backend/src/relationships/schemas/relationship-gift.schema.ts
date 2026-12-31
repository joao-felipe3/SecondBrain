import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

export const GIFT_KINDS = ['item', 'experience'] as const;
export type GiftKind = (typeof GIFT_KINDS)[number];

export const GIFT_ORIGINS = ['she_asked', 'my_idea', 'ai_suggestion'] as const;
export type GiftOrigin = (typeof GIFT_ORIGINS)[number];

export const GIFT_STATUSES = ['idea', 'planned', 'bought', 'wrapped', 'given'] as const;
export type GiftStatus = (typeof GIFT_STATUSES)[number];

/**
 * Banco de ideias, planejamento e histórico de presentes (Itens 16–20).
 * Todo o conteúdo fica cifrado em `encryptedPayload`; `orderDeadlineAt` serve apenas para aviso discreto.
 */
@Schema({ collection: 'relationship_gifts', timestamps: true })
export class RelationshipGift extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  personId: string;

  @Prop({ required: true, enum: GIFT_KINDS, default: 'item' })
  kind: GiftKind;

  @Prop({ required: true, enum: GIFT_ORIGINS, default: 'my_idea' })
  origin: GiftOrigin;

  @Prop({ required: true, enum: GIFT_STATUSES, default: 'idea', index: true })
  status: GiftStatus;

  /** Data-limite para comprar antes do prazo de entrega estourar (aviso discreto, Item 19). */
  @Prop({ type: String, default: null, index: true })
  orderDeadlineAt: string | null;

  @Prop({ type: Object, required: true })
  encryptedPayload: EncryptedEnvelope;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RelationshipGiftSchema = SchemaFactory.createForClass(RelationshipGift);
RelationshipGiftSchema.index({ userId: 1, personId: 1, status: 1 });
