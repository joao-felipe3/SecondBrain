import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

/** De onde veio a mudança. */
export const CHANGE_SOURCES = ['week-adjust', 'auto-progress', 'night-plan', 'absence'] as const;
export type AppChangeSource = (typeof CHANGE_SOURCES)[number];

const KEEP_DAYS = 90;

/** O que o app mudou, com o motivo e o que é preciso para desfazer (Fase 16, itens 7 e 27, ADR-033). */
@Schema({ collection: 'app_changes', timestamps: true })
export class AppChange {
  @Prop({ required: true })
  userId!: string;

  @Prop({ type: String, enum: CHANGE_SOURCES, required: true })
  source!: AppChangeSource;

  /** Única por pessoa: registrar a mesma mudança de novo não duplica. */
  @Prop({ required: true })
  key!: string;

  /** Uma frase, como aparece na lista. */
  @Prop({ required: true })
  title!: string;

  @Prop({ default: '' })
  reason!: string;

  /** A versão da regra que decidiu e os números que ela usou. */
  @Prop({ required: true })
  version!: number;

  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  basis!: Record<string, unknown>;

  /** O antes e o depois, no formato de quem sabe desfazer. */
  @Prop({ type: MongooseSchema.Types.Mixed, default: () => ({}) })
  data!: Record<string, unknown>;

  @Prop({ type: Date, required: true })
  at!: Date;

  @Prop({ type: Date, default: null })
  undoneAt!: Date | null;
}

export const AppChangeSchema = SchemaFactory.createForClass(AppChange);
AppChangeSchema.index({ userId: 1, key: 1 }, { unique: true });
AppChangeSchema.index({ userId: 1, at: -1 });
AppChangeSchema.index({ at: 1 }, { expireAfterSeconds: KEEP_DAYS * 86_400 });
