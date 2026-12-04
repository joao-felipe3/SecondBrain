import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const LOOT_LIMITS = {
  maxPerUser: 200,
  titleMax: 80,
  noteMax: 1000,
  maxSteps: 10,
  stepMax: 80,
  maxTags: 8,
  tagMax: 24,
} as const;

/**
 * Loot de conhecimento (itens 16 e 17): um pacote reutilizável guardado ao concluir algo difícil (nota + passos +
 * etiquetas). Ao ser guardado, também vira modelo de tarefa (`templateId`), para "usar" numa tarefa nova.
 */
@Schema({ collection: 'game_loot', timestamps: true })
export class GameLoot extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, maxlength: LOOT_LIMITS.titleMax })
  title: string;

  @Prop({ default: '', maxlength: LOOT_LIMITS.noteMax })
  note: string;

  @Prop({ type: [String], default: [] })
  steps: string[];

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ type: String, default: null })
  sourceTaskId: string | null;

  @Prop({ type: String, default: '' })
  sourceTaskName: string;

  @Prop({ type: String, default: null })
  projectId: string | null;

  /** Modelo de tarefa criado junto (pode faltar se o limite de modelos já foi atingido). */
  @Prop({ type: String, default: null })
  templateId: string | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const GameLootSchema = SchemaFactory.createForClass(GameLoot);
GameLootSchema.index({ userId: 1, createdAt: -1 });
GameLootSchema.index({ userId: 1, tags: 1 });
