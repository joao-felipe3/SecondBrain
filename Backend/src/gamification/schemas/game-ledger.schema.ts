import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';

/** O que gerou o lançamento. */
export const LEDGER_KINDS = [
  'task-completed',
  // manutenção concluída: sem ganho, só marca o dia como dia com ação
  'upkeep-completed',
  'focus-session',
  'check-in',
  'hp-change',
  'reward-redeemed',
  'streak-freeze',
  'mission',
  'achievement',
  'bonus',
  'habit-skipped',
  'adjustment',
] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

/**
 * Livro-razão do jogo (append-only). Cada ganho ou perda é um lançamento; nada é apagado nem editado (correção entra
 * como `adjustment`). A `idempotencyKey` é única: reprocessar o mesmo evento não duplica. O estado do personagem é a
 * dobra destes lançamentos, na ordem de `createdAt` e `_id`.
 */
@Schema({ collection: 'game_ledger', timestamps: { createdAt: true, updatedAt: false } })
export class GameLedgerEntry extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true, enum: LEDGER_KINDS })
  kind: LedgerKind;

  @Prop({
    type: { xp: Number, coins: Number, hp: Number },
    _id: false,
    default: () => ({ xp: 0, coins: 0, hp: 0 }),
  })
  deltas: { xp: number; coins: number; hp: number };

  /** Evento de origem e id do objeto (tarefa, sessão, recompensa...). */
  @Prop({ type: { event: String, refId: String }, _id: false, default: () => ({}) })
  source: { event?: string; refId?: string };

  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true })
  rulesVersion: number;

  /** Dia local (AAAA-MM-DD) em que aconteceu, no fuso do usuário. */
  @Prop({ required: true })
  dayKey: string;

  /** Quando aconteceu de fato (pode ser antes de `createdAt`, na migração retroativa). */
  @Prop({ required: true })
  occurredAt: Date;

  /** Por que ganhou ou perdeu (o usuário vê). */
  @Prop({ type: [String], default: [] })
  explanation: string[];

  /** Modificadores que mudaram o valor. */
  @Prop({ type: [String], default: [] })
  modifiers: string[];

  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  meta: Record<string, unknown>;

  createdAt?: Date;
}

export const GameLedgerSchema = SchemaFactory.createForClass(GameLedgerEntry);
GameLedgerSchema.index({ idempotencyKey: 1 }, { unique: true });
GameLedgerSchema.index({ userId: 1, createdAt: 1, _id: 1 });
GameLedgerSchema.index({ userId: 1, dayKey: 1, kind: 1 });

// avisa as visões ao vivo e o cache das leituras a cada gravação (Fase 7, Onda C)
GameLedgerSchema.plugin(trackChanges('game'));
