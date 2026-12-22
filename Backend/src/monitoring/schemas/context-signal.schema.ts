import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { DOPAMINE_CATEGORY_IDS, type DopamineCategoryId } from '../rules/dopamine-sources.util';
import type {
  ClassificationSource,
  SignalClassification,
  SignalSource,
} from '../rules/signal-sanitizer.util';

@Schema({ collection: 'context_signals', timestamps: true })
export class ContextSignal extends Document {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, enum: ['manual', 'app', 'os-guardian'], required: true })
  source!: SignalSource;

  @Prop({ type: String, required: true, maxlength: 140 })
  sanitizedText!: string;

  @Prop({ type: String, default: null })
  extractedHost!: string | null;

  @Prop({ type: String, default: null, maxlength: 60 })
  appOrSite!: string | null;

  @Prop({ type: String, default: null })
  categoryHint!: string | null;

  @Prop({ type: String, default: null })
  activeTaskId!: string | null;

  @Prop({ type: String, enum: ['productive', 'neutral', 'distracted'], required: true })
  classification!: SignalClassification;

  @Prop({ type: Number, required: true, min: 0, max: 1 })
  confidence!: number;

  @Prop({ type: String, required: true, maxlength: 240 })
  rationale!: string;

  @Prop({
    type: String,
    enum: ['privacy-rule', 'ai', 'heuristic', 'user-corrected', 'guardian'],
    required: true,
  })
  classificationSource!: ClassificationSource;

  @Prop({ type: Boolean, default: true })
  allowAiSnapshot!: boolean;

  /** Só nos sinais do Guardião (Fase 13): a categoria e quanto tempo durou. */
  @Prop({ type: String, enum: [...DOPAMINE_CATEGORY_IDS, null], default: null })
  dopamineCategory!: DopamineCategoryId | null;

  @Prop({ type: Number, default: null, min: 1 })
  durationSeconds!: number | null;

  /** Id criado no cliente: reenviar o mesmo sinal depois de uma queda de rede não conta em dobro. */
  @Prop({ type: String, default: null })
  clientEventId!: string | null;

  /** Continuação de uma visita que já mandou um sinal: conta tempo, não conta como outra distração. */
  @Prop({ type: Boolean, default: false })
  continuation!: boolean;

  @Prop({ type: String, required: true })
  dayKey!: string;

  @Prop({ type: Date, required: true, default: Date.now })
  occurredAt!: Date;
}

export const ContextSignalSchema = SchemaFactory.createForClass(ContextSignal);
ContextSignalSchema.index({ userId: 1, occurredAt: -1 });
ContextSignalSchema.index({ userId: 1, dayKey: 1 });
ContextSignalSchema.index(
  { userId: 1, clientEventId: 1 },
  { unique: true, partialFilterExpression: { clientEventId: { $type: 'string' } } },
);
ContextSignalSchema.plugin(trackChanges('monitoring'));
