import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { EncryptedEnvelope } from '../relationships.types';

export type RelationshipReflectionDocument = HydratedDocument<RelationshipReflection>;
export type ReflectionKind = 'weekly' | 'my_side' | 'after_fight';

/**
 * Reflexões cifradas (Fase 20, Itens 14, 29, 30 e 31):
 * - `weekly`: reflexão semanal opcional (3 min) + revisão de gratidão específica
 * - `my_side`: o que sinto, do que preciso, o que quero conversar (nunca lista de defeitos dela)
 * - `after_fight`: visão de fora (7 min), só após esfriar, 4 passos guiados, sem placar nem veredito
 */
@Schema({ collection: 'relationship_reflections', timestamps: true })
export class RelationshipReflection {
  @Prop({ required: true, index: true })
  userId!: string;

  @Prop({ required: true, index: true })
  personId!: string;

  @Prop({ type: String, enum: ['weekly', 'my_side', 'after_fight'], required: true })
  kind!: ReflectionKind;

  @Prop({ type: String, required: true })
  date!: string;

  @Prop({ type: Object, required: true })
  encryptedPayload!: EncryptedEnvelope;
}

export const RelationshipReflectionSchema = SchemaFactory.createForClass(RelationshipReflection);
RelationshipReflectionSchema.index({ userId: 1, personId: 1, kind: 1, date: -1 });
