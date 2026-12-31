import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

export type RelationshipAgreementDocument = HydratedDocument<RelationshipAgreement>;
export type AgreementStatus = 'active' | 'needs_change' | 'retired';
export type AgreementReviewOutcome = 'works' | 'needs_change' | 'retired';

/**
 * Combinados (Fase 20, Item 32).
 * Acordos com data de revisão ("funciona / precisa mudar / não faz mais sentido"), sem contar falhas.
 */
@Schema({ collection: 'relationship_agreements', timestamps: true })
export class RelationshipAgreement {
  @Prop({ required: true, index: true })
  userId!: string;

  @Prop({ required: true, index: true })
  personId!: string;

  @Prop({ type: String, enum: ['active', 'needs_change', 'retired'], default: 'active' })
  status!: AgreementStatus;

  @Prop({ type: String, default: null })
  reviewDate!: string | null;

  @Prop({ type: Object, required: true })
  encryptedPayload!: EncryptedEnvelope;
}

export const RelationshipAgreementSchema = SchemaFactory.createForClass(RelationshipAgreement);
RelationshipAgreementSchema.index({ userId: 1, personId: 1, status: 1, reviewDate: 1 });
