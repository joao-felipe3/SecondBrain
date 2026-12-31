import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

export type RelationshipMomentDocument = HydratedDocument<RelationshipMoment>;

/**
 * Diário de momentos cifrado (Fase 20, Item 28).
 * Texto, foto (data URL segura cifrada dentro do envelope) e data, com linha do tempo e álbum.
 */
@Schema({ collection: 'relationship_moments', timestamps: true })
export class RelationshipMoment {
  @Prop({ required: true, index: true })
  userId!: string;

  @Prop({ required: true, index: true })
  personId!: string;

  @Prop({ type: String, required: true })
  date!: string;

  @Prop({ type: Boolean, default: false })
  hasPhoto!: boolean;

  @Prop({ type: Object, required: true })
  encryptedPayload!: EncryptedEnvelope;
}

export const RelationshipMomentSchema = SchemaFactory.createForClass(RelationshipMoment);
RelationshipMomentSchema.index({ userId: 1, personId: 1, date: -1, createdAt: -1 });
