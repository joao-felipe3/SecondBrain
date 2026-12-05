import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { HERO_MOODS, type HeroMood } from './player.levels';

/** Origem de um ganho do livro antigo do herói (hoje só histórico, importado pela gamificação). */
export type XpSource = 'task' | 'pomodoro';

/**
 * O herói do jogador: equipamento. `totalXp`, `mood` e `moodAt` são da versão anterior (antes da gamificação virar a
 * fonte única, 05/12/2026); ficam no documento como histórico e não são mais lidos.
 */
@Schema({ collection: 'players', timestamps: true })
export class Player extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ default: 0, min: 0 })
  totalXp: number;

  @Prop({ type: String, enum: HERO_MOODS, default: 'neutro' })
  mood: HeroMood;

  @Prop({ type: Date, default: null })
  moodAt: Date | null;

  /** slot -> id do item do manifesto da arte (hero-avatar.json) */
  @Prop({ type: Object, default: {} })
  equipped: Record<string, string>;
}

export const PlayerSchema = SchemaFactory.createForClass(Player);
PlayerSchema.index({ userId: 1 }, { unique: true });

/**
 * Livro de XP antigo do herói (até 05/12/2026; a gamificação importa estes ganhos). Cada ganho tem origem e id de origem únicos. Repetir o mesmo ganho (fila de reenvio do pomodoro,
 * evento duplicado) bate no índice único e não conta duas vezes.
 */
@Schema({ collection: 'player_xp', timestamps: false })
export class XpEntry extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ type: String, required: true, enum: ['task', 'pomodoro'] })
  source: XpSource;

  @Prop({ required: true })
  sourceId: string;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ default: '' })
  label: string;

  @Prop({ type: Date, default: () => new Date() })
  at: Date;
}

export const XpEntrySchema = SchemaFactory.createForClass(XpEntry);
XpEntrySchema.index({ userId: 1, source: 1, sourceId: 1 }, { unique: true });
XpEntrySchema.index({ userId: 1, at: -1 });

/** Check-in manual de humor (#2). O histórico fica para sequências e missões (#10). */
@Schema({ collection: 'player_checkins', timestamps: false })
export class Checkin extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ type: String, required: true, enum: HERO_MOODS })
  mood: HeroMood;

  @Prop({ type: Date, default: () => new Date() })
  at: Date;
}

export const CheckinSchema = SchemaFactory.createForClass(Checkin);
CheckinSchema.index({ userId: 1, at: -1 });
