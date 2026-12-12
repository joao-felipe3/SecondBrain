import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { PrivacyMatchType, SignalClassification } from '../rules/signal-sanitizer.util';

@Schema({ collection: 'monitoring_privacy_rules', timestamps: true })
export class MonitoringPrivacyRule extends Document {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, required: true, trim: true, lowercase: true, maxlength: 120 })
  pattern!: string;

  @Prop({ type: String, enum: ['domain', 'app', 'keyword'], default: 'keyword' })
  matchType!: PrivacyMatchType;

  @Prop({ type: Boolean, default: true })
  recordSignal!: boolean;

  @Prop({ type: Boolean, default: true })
  allowAi!: boolean;

  @Prop({ type: String, enum: ['productive', 'neutral', 'distracted', null], default: null })
  forcedLabel!: SignalClassification | null;

  @Prop({ type: String, enum: ['manual', 'feedback'], default: 'manual' })
  origin!: 'manual' | 'feedback';
}

export const MonitoringPrivacyRuleSchema = SchemaFactory.createForClass(MonitoringPrivacyRule);
MonitoringPrivacyRuleSchema.index({ userId: 1, pattern: 1 }, { unique: true });
MonitoringPrivacyRuleSchema.plugin(trackChanges('monitoring'));
