import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { IfThenActionType, IfThenTriggerType } from './if-then-rule.schema';

export type InterventionLogDocument = HydratedDocument<InterventionLog>;

export type InterventionStatus = 'pending' | 'snoozed' | 'dismissed' | 'accepted';

@Schema({ collection: 'intervention_logs', timestamps: true })
export class InterventionLog {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, default: null })
  ruleId!: string | null;

  @Prop({
    type: String,
    enum: ['task-postponed', 'time-of-day', 'distraction-streak', 'low-checkin', 'focus-interrupted'],
    required: true,
  })
  triggerType!: IfThenTriggerType;

  @Prop({
    type: String,
    enum: [
      'suggest-5min-sprint',
      'gentle-nudge',
      'quick-checkin',
      'resume-mission',
      'suggest-decompose',
      'suggest-upkeep',
      'suggest-small-wins',
      'custom-message',
    ],
    required: true,
  })
  actionType!: IfThenActionType;

  @Prop({ type: String, required: true, maxlength: 100 })
  title!: string;

  @Prop({ type: String, required: true, maxlength: 240 })
  message!: string;

  @Prop({ type: String, default: null })
  suggestedTaskId!: string | null;

  @Prop({ type: String, default: null })
  suggestedTaskName!: string | null;

  @Prop({ type: Number, required: true, default: 5 })
  sprintMinutes!: number;

  @Prop({
    type: String,
    enum: ['pending', 'snoozed', 'dismissed', 'accepted'],
    default: 'pending',
    index: true,
  })
  status!: InterventionStatus;

  @Prop({ type: Date, default: null })
  snoozedUntil!: Date | null;

  @Prop({ type: Boolean, default: false })
  activeCombatWarning!: boolean;

  @Prop({ type: Date, default: () => new Date(), index: true })
  occurredAt!: Date;
}

export const InterventionLogSchema = SchemaFactory.createForClass(InterventionLog);
InterventionLogSchema.index({ userId: 1, status: 1, occurredAt: -1 });
InterventionLogSchema.plugin(trackChanges('monitoring'));
