import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { PERSON_ROLES, type EncryptedEnvelope, type PersonRole } from '../relationships.types';

/**
 * Registro cifrado de uma pessoa no Quarto & Diário (Fase 20, itens 1, 5, 6 e 40).
 * Nome, gostos, tamanhos, alergias, "Quem é quem" e objetivos ficam cifrados em `encryptedPayload`.
 */
@Schema({ collection: 'relationship_people', timestamps: true })
export class RelationshipPerson extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, enum: PERSON_ROLES, default: 'partner' })
  role: PersonRole;

  @Prop({ default: false })
  isPrimaryPartner: boolean;

  @Prop({ type: Object, required: true })
  encryptedPayload: EncryptedEnvelope;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RelationshipPersonSchema = SchemaFactory.createForClass(RelationshipPerson);
RelationshipPersonSchema.index({ userId: 1, isPrimaryPartner: -1 });
