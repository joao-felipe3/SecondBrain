import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

/**
 * Nota cifrada sobre uma pessoa (Itens 1–4, 7–8 e 40).
 * Texto, categoria, origem (ela contou / eu percebi / é palpite) e histórico ficam cifrados em `encryptedPayload`.
 */
@Schema({ collection: 'relationship_notes', timestamps: true })
export class RelationshipNote extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  personId: string;

  /** `true` quando capturada em 5 segundos para organizar depois (Itens 7 e 8). */
  @Prop({ default: false, index: true })
  inInbox: boolean;

  @Prop({ type: Object, required: true })
  encryptedPayload: EncryptedEnvelope;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RelationshipNoteSchema = SchemaFactory.createForClass(RelationshipNote);
RelationshipNoteSchema.index({ userId: 1, personId: 1, createdAt: -1 });
