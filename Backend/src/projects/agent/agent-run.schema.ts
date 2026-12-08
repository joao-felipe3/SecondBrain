import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import type { AgentRunStatus, AgentStepState } from './agent.types';

export type AgentRunDocument = AgentRun & Document;

/** Uma execução do agente: o estado de cada etapa e o rascunho completo, guardados no servidor. */
@Schema({ timestamps: true, collection: 'project_agent_runs' })
export class AgentRun {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Project' })
  projectId!: Types.ObjectId;

  @Prop({ required: true, default: 'running' })
  status!: AgentRunStatus;

  /** true enquanto a execução ocupa o projeto; o índice único abaixo impede duas ao mesmo tempo */
  @Prop({ default: true })
  open!: boolean;

  @Prop({ type: Object, default: {} })
  input!: Record<string, unknown>;

  @Prop({ type: [Object], default: [] })
  steps!: AgentStepState[];

  @Prop({ type: Object, default: {} })
  draft!: Record<string, unknown>;

  @Prop({ type: [String], default: [] })
  applied!: string[];

  @Prop({ type: Object, default: { calls: 0, searches: 0 } })
  spent!: { calls: number; searches: number };

  @Prop({ type: Object })
  limits!: { maxCalls: number; maxSearches: number };
}

export const AgentRunSchema = SchemaFactory.createForClass(AgentRun);
AgentRunSchema.index({ projectId: 1 }, { unique: true, partialFilterExpression: { open: true } });
AgentRunSchema.index({ projectId: 1, createdAt: -1 });
