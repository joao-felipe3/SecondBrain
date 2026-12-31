import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

export type RelationshipProtectedBlockDocument = HydratedDocument<RelationshipProtectedBlock>;
export type ProtectedBlockStatus = 'scheduled' | 'completed' | 'cancelled';

/**
 * Bloco de Tempo Protegido — encontros e rituais (Fase 20, Itens 25–27 e 46).
 * Na Rotina Invisível vira apenas "Reservado"; janelas de silêncio ficam em `ProtectedWindow` sem motivo.
 */
@Schema({ collection: 'relationship_protected_blocks', timestamps: true })
export class RelationshipProtectedBlock {
  @Prop({ required: true, index: true })
  userId!: string;

  @Prop({ required: true, index: true })
  personId!: string;

  @Prop({ type: String, required: true })
  date!: string;

  @Prop({ type: Number, required: true })
  startMinute!: number;

  @Prop({ type: Number, required: true })
  durationMinutes!: number;

  @Prop({ type: Boolean, default: false })
  isRitual!: boolean;

  @Prop({ type: Number, default: null })
  recurrenceWeeklyDay!: number | null;

  @Prop({ type: Boolean, default: true })
  silenceGuardian!: boolean;

  @Prop({ type: Boolean, default: true })
  muteWorkNotices!: boolean;

  @Prop({ type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' })
  status!: ProtectedBlockStatus;

  @Prop({ type: String, default: null })
  routineCommitmentId!: string | null;

  @Prop({ type: Number, default: 0 })
  tzOffsetMinutes!: number;

  @Prop({ type: Object, required: true })
  encryptedPayload!: EncryptedEnvelope;
}

export const RelationshipProtectedBlockSchema = SchemaFactory.createForClass(RelationshipProtectedBlock);
RelationshipProtectedBlockSchema.index({ userId: 1, personId: 1, date: 1, startMinute: 1 });
