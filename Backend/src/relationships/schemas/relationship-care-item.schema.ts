import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

export const CARE_ITEM_KINDS = ['discreet_help', 'gratitude'] as const;
export type CareItemKind = (typeof CARE_ITEM_KINDS)[number];

export const CARE_ITEM_STATUSES = ['planned', 'done', 'archived'] as const;
export type CareItemStatus = (typeof CARE_ITEM_STATUSES)[number];

/**
 * Cuidado no dia a dia (Fase 20 — Fatia 2, itens 13 e 14):
 * - `discreet_help`: ajuda discreta antes de período pesado dela (pode virar bloco "Reservado" na agenda).
 * - `gratitude`: gratidão específica pelo que ela fez (revisada na reflexão semanal, sem frase pronta).
 */
@Schema({ collection: 'relationship_care_items', timestamps: true })
export class RelationshipCareItem extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  personId: string;

  @Prop({ required: true, enum: CARE_ITEM_KINDS })
  kind: CareItemKind;

  @Prop({ required: true, enum: CARE_ITEM_STATUSES, default: 'planned' })
  status: CareItemStatus;

  @Prop({ type: String, default: null })
  scheduledDate: string | null;

  /** ID do compromisso genérico `"Reservado"` na Rotina Invisível (Item 46). */
  @Prop({ type: String, default: null })
  routineCommitmentId: string | null;

  /** Os dias em que há lembrete, sem dizer de quê. */
  @Prop({ type: [String], default: [] })
  remindDays: string[];

  @Prop({ type: Object, required: true })
  encryptedPayload: EncryptedEnvelope;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RelationshipCareItemSchema = SchemaFactory.createForClass(RelationshipCareItem);
RelationshipCareItemSchema.index({ userId: 1, personId: 1, kind: 1 });
