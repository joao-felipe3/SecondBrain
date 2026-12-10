import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';

export const RPG_JOB_STATUSES = ['queued', 'running', 'succeeded', 'failed'] as const;
export type RpgJobStatus = (typeof RPG_JOB_STATUSES)[number];

/**
 * Fila persistida de geração de entidades RPG (Fase 10, itens 1 a 5).
 * Segue o padrão P-01 do `AgentRunStore`: retries com backoff, idempotência por `taskId` e retomada no boot.
 */
@Schema({ collection: 'rpg_generation_jobs', timestamps: true })
export class RpgGenerationJob extends Document {
  @Prop({ required: true })
  userId: string;

  @Prop({ required: true })
  taskId: string;

  @Prop({ type: String, default: null })
  projectId: string | null;

  @Prop({ required: true, enum: RPG_JOB_STATUSES, default: 'queued' })
  status: RpgJobStatus;

  @Prop({ required: true, default: 0 })
  attempts: number;

  @Prop({ required: true, default: 3 })
  maxAttempts: number;

  @Prop({ required: true, default: () => new Date() })
  nextRunAt: Date;

  @Prop({ required: true })
  idempotencyKey: string;

  @Prop({ required: true, default: 1 })
  generationVersion: number;

  @Prop({ default: false })
  forceAi: boolean;

  @Prop({ default: false })
  proceduralOnly: boolean;

  /** Snapshot imutável da entrada para garantir replay determinístico (item 5). */
  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  payloadSnapshot: Record<string, unknown>;

  @Prop({ type: String, default: null })
  lastError: string | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RpgGenerationJobSchema = SchemaFactory.createForClass(RpgGenerationJob);
RpgGenerationJobSchema.index({ idempotencyKey: 1 }, { unique: true });
RpgGenerationJobSchema.index({ userId: 1, taskId: 1 });
RpgGenerationJobSchema.index({ status: 1, nextRunAt: 1 });
RpgGenerationJobSchema.plugin(trackChanges('rpg'));
