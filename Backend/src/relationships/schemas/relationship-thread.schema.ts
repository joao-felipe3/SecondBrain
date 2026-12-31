import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  THREAD_KINDS,
  THREAD_STATUSES,
  type EncryptedEnvelope,
  type ThreadKind,
  type ThreadStatus,
} from '../relationships.types';

/**
 * Fio aberto cifrado: evento com data, boa notícia, marco de objetivo ou item para próxima conversa
 * (Itens 6, 9, 10, 11 e 40). `remindAt` guarda apenas a data para disparo de aviso discreto ("Você tem um lembrete").
 */
@Schema({ collection: 'relationship_threads', timestamps: true })
export class RelationshipThread extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  personId: string;

  @Prop({ required: true, enum: THREAD_KINDS, default: 'event' })
  kind: ThreadKind;

  @Prop({ required: true, enum: THREAD_STATUSES, default: 'open', index: true })
  status: ThreadStatus;

  /** Apenas data (`YYYY-MM-DD`) para lembrete discreto sem expor nome ou assunto (Item 41). */
  @Prop({ type: String, default: null, index: true })
  remindAt: string | null;

  @Prop({ type: Object, required: true })
  encryptedPayload: EncryptedEnvelope;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RelationshipThreadSchema = SchemaFactory.createForClass(RelationshipThread);
RelationshipThreadSchema.index({ userId: 1, personId: 1, status: 1 });
