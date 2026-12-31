import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

/**
 * Datas importantes com avisos escalonados configuráveis (Item 15).
 * `nextRemindAt` guarda apenas a data do próximo aviso discreto ("Você tem um lembrete", Item 41).
 */
@Schema({ collection: 'relationship_dates', timestamps: true })
export class RelationshipDate extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  personId: string;

  @Prop({ type: String, default: null, index: true })
  nextRemindAt: string | null;

  /** Os dias de todos os avisos dos próximos anos, sem dizer de quê: o servidor os lê com o cofre trancado. */
  @Prop({ type: [String], default: undefined })
  remindDays?: string[];

  @Prop({ type: Object, required: true })
  encryptedPayload: EncryptedEnvelope;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RelationshipDateSchema = SchemaFactory.createForClass(RelationshipDate);
RelationshipDateSchema.index({ userId: 1, personId: 1, nextRemindAt: 1 });
