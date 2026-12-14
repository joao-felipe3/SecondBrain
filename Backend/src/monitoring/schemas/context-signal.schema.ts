import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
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
    enum: ['privacy-rule', 'ai', 'heuristic', 'user-corrected'],
    required: true,
  })
  classificationSource!: ClassificationSource;

  @Prop({ type: Boolean, default: true })
  allowAiSnapshot!: boolean;

  @Prop({ type: String, required: true })
  dayKey!: string;

  @Prop({ type: Date, required: true, default: Date.now })
  occurredAt!: Date;
}

export const ContextSignalSchema = SchemaFactory.createForClass(ContextSignal);
ContextSignalSchema.index({ userId: 1, occurredAt: -1 });
ContextSignalSchema.index({ userId: 1, dayKey: 1 });
ContextSignalSchema.plugin(trackChanges('monitoring'));
