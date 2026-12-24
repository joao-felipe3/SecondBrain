import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export const JOB_STATUSES = ['queued', 'running', 'done', 'dead'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/** Um trabalho em segundo plano (Fase 16, itens 3 e 6, ADR-033). `kind` e `key` juntos são únicos: pedir de novo não duplica. */
@Schema({ collection: 'background_jobs', timestamps: true })
export class BackgroundJob {
  @Prop({ required: true })
  kind!: string;

  @Prop({ required: true })
  key!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  payload!: Record<string, unknown>;

  @Prop({ type: String, enum: JOB_STATUSES, default: 'queued' })
  status!: JobStatus;

  /** Quantas vezes começou. Também identifica quem está com o trabalho: só a tentativa atual pode encerrá-lo. */
  @Prop({ default: 0 })
  attempts!: number;

  @Prop({ required: true })
  runAt!: Date;

  /** Enquanto roda: passou daqui sem terminar, o processo caiu e outro pode pegar. */
  @Prop({ type: Date, default: null })
  lockedUntil!: Date | null;

  @Prop({ type: String, default: null })
  lastError!: string | null;

  /** Só nos concluídos: o Mongo apaga sozinho. O que desistiu fica para ser visto. */
  @Prop({ type: Date })
  expireAt?: Date;
}

export const BackgroundJobSchema = SchemaFactory.createForClass(BackgroundJob);
BackgroundJobSchema.index({ kind: 1, key: 1 }, { unique: true });
BackgroundJobSchema.index({ status: 1, runAt: 1 });
BackgroundJobSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
