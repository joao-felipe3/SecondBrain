import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export const CYCLE_STATUSES = ['closed', 'reopened'] as const;
export type CycleStatus = (typeof CYCLE_STATUSES)[number];

export const CYCLE_TEXT_MAX = 1000;

/** Relatório de legado (item 14), montado por regras a partir das tarefas, das sessões e do razão. */
export interface LegacyReport {
  projectName: string;
  tasksTotal: number;
  tasksDone: number;
  tasksOpen: number;
  /** Até 10 tarefas concluídas, das mais recentes. */
  doneSample: string[];
  focusMinutes: number;
  focusSessions: number;
  wavesTouched: number;
  xpEarned: number;
  /** Frases do relatório (o que foi feito, o que ficou), em português. */
  summary: string[];
  /** O que o usuário escreveu ao encerrar. */
  decisions: string;
  causes: string;
  learnings: string;
}

/**
 * Ciclo de um projeto (item 13): encerrar com dignidade um projeto que não deu certo, por decisão do usuário (nunca
 * automático). Base da meta-progressão roguelite da Fase 10 (item 40). O projeto em si não é alterado.
 */
@Schema({ collection: 'game_cycles', timestamps: true })
export class GameCycle extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  projectId: string;

  /** Número do ciclo daquele projeto (1, 2, 3...). */
  @Prop({ required: true })
  number: number;

  @Prop({ required: true, enum: CYCLE_STATUSES })
  status: CycleStatus;

  /** Manter o XP do projeto (item 15, padrão: sim). Sem manter, o XP dele sai num lançamento de ajuste. */
  @Prop({ default: true })
  keepProgress: boolean;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  legacy: LegacyReport;

  @Prop({ required: true })
  closedAt: Date;

  @Prop({ type: Date, default: null })
  reopenedAt: Date | null;

  createdAt?: Date;
}

export const GameCycleSchema = SchemaFactory.createForClass(GameCycle);
GameCycleSchema.index({ userId: 1, projectId: 1, number: 1 });
