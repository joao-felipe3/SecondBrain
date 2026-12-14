import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import {
  MONSTER_TYPES,
  RPG_ENTITY_KINDS,
  type BossGates,
  type MonsterType,
  type RpgEntityKind,
} from '../rules/rpg-generator.util';

export const RPG_GENERATION_SOURCES = ['ai', 'procedural'] as const;
export type RpgGenerationSource = (typeof RPG_GENERATION_SOURCES)[number];

/**
 * Entidade RPG ligada a uma Quest/Marco (Fase 10, Fatia 2).
 * Guarda `narrativeTitle` sem alterar `task.name`, além de `generationVersion`, `rawResponse` e `validatedEntity`.
 */
@Schema({ collection: 'rpg_entities', timestamps: true })
export class RpgEntity extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  taskId: string;

  @Prop({ type: String, default: null })
  projectId: string | null;

  @Prop({ type: String, default: null })
  waveId: string | null;

  @Prop({ required: true, enum: RPG_ENTITY_KINDS, default: 'encounter' })
  kind: RpgEntityKind;

  @Prop({ required: true })
  narrativeTitle: string;

  @Prop({ required: true })
  monsterName: string;

  @Prop({ required: true, enum: MONSTER_TYPES, default: 'goblin' })
  monsterType: MonsterType;

  @Prop({ type: String, default: '' })
  flavorText: string;

  @Prop({ required: true, min: 1 })
  maxHp: number;

  @Prop({ required: true, min: 0 })
  currentHp: number;

  @Prop({ required: true, enum: ['active', 'defeated'], default: 'active' })
  status: 'active' | 'defeated';

  @Prop({
    type: {
      minSessions: { type: Number, default: 0 },
      minDrills: { type: Number, default: 0 },
      minDurability: { type: Number, default: 0 },
    },
    default: () => ({ minSessions: 0, minDrills: 0, minDurability: 0 }),
  })
  gates: BossGates;

  @Prop({ required: true, default: 1 })
  generationVersion: number;

  @Prop({ required: true, enum: RPG_GENERATION_SOURCES, default: 'procedural' })
  generationSource: RpgGenerationSource;

  /** Resposta bruta da IA para auditoria (item 4); nula na geração procedural. */
  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  rawResponse: unknown;

  /** Saída validada usada pelo gameplay. */
  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  validatedEntity: Record<string, unknown>;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RpgEntitySchema = SchemaFactory.createForClass(RpgEntity);
RpgEntitySchema.index({ userId: 1, taskId: 1 }, { unique: true });
RpgEntitySchema.index({ userId: 1, projectId: 1 });
RpgEntitySchema.plugin(trackChanges('rpg'));
