import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';

/**
 * Contexto narrativo estruturado do Projeto = Reino/Facção (Fase 10, item 42).
 * Evita depender de histórico longo e impede deriva narrativa entre gerações.
 */
@Schema({ collection: 'realm_lore', timestamps: true })
export class RealmLore extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  projectId: string;

  @Prop({ required: true })
  realmName: string;

  @Prop({ required: true, default: 'Ordem dos Estrategistas' })
  faction: string;

  @Prop({ required: true, default: 'medieval épico' })
  tone: string;

  @Prop({ type: String, default: '' })
  summary: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RealmLoreSchema = SchemaFactory.createForClass(RealmLore);
RealmLoreSchema.index({ userId: 1, projectId: 1 }, { unique: true });
RealmLoreSchema.plugin(trackChanges('rpg'));
