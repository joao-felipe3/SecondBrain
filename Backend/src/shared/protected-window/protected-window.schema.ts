import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ProtectedWindowDocument = HydratedDocument<ProtectedWindow>;

/**
 * Janela opaca de tempo protegido (Fase 20, Itens 25–26 e 46).
 * Guarda APENAS horários e flags neutras de silêncio: zero nomes, zero pessoas, zero motivo.
 */
@Schema({ collection: 'relationship_protected_windows', timestamps: true })
export class ProtectedWindow {
  @Prop({ required: true, index: true })
  userId!: string;

  @Prop({ required: true })
  sourceRefId!: string;

  @Prop({ required: true })
  startAt!: Date;

  @Prop({ required: true })
  endAt!: Date;

  @Prop({ type: Boolean, default: true })
  silenceGuardian!: boolean;

  @Prop({ type: Boolean, default: true })
  muteWorkNotices!: boolean;
}

export const ProtectedWindowSchema = SchemaFactory.createForClass(ProtectedWindow);
ProtectedWindowSchema.index({ userId: 1, sourceRefId: 1 }, { unique: true });
ProtectedWindowSchema.index({ userId: 1, startAt: 1, endAt: 1 });
