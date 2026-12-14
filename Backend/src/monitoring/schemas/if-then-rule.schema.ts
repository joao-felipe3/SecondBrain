import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

export type IfThenRuleDocument = HydratedDocument<IfThenRule>;

export type IfThenTriggerType =
  'task-postponed' | 'time-of-day' | 'distraction-streak' | 'low-checkin' | 'focus-interrupted';

export type IfThenActionType =
  | 'suggest-5min-sprint'
  | 'gentle-nudge'
  | 'quick-checkin'
  | 'resume-mission'
  | 'suggest-decompose'
  | 'suggest-upkeep'
  | 'suggest-small-wins'
  | 'custom-message';

export interface IfThenTrigger {
  type: IfThenTriggerType;
  minPostpones?: number;
  hhmm?: string;
  minStreak?: number;
  maxRating?: number;
}

export interface IfThenAction {
  type: IfThenActionType;
  message: string;
  sprintMinutes?: number;
}

const TriggerSchema = new MongooseSchema(
  {
    type: {
      type: String,
      enum: ['task-postponed', 'time-of-day', 'distraction-streak', 'low-checkin', 'focus-interrupted'],
      required: true,
    },
    minPostpones: { type: Number, required: false },
    hhmm: { type: String, required: false },
    minStreak: { type: Number, required: false },
    maxRating: { type: Number, required: false },
  },
  { _id: false },
);

const ActionSchema = new MongooseSchema(
  {
    type: {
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
    },
    message: { type: String, required: true, maxlength: 220 },
    sprintMinutes: { type: Number, required: false, default: 5 },
  },
  { _id: false },
);

@Schema({ collection: 'if_then_rules', timestamps: true })
export class IfThenRule {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ type: TriggerSchema, required: true })
  trigger!: IfThenTrigger;

  @Prop({ type: ActionSchema, required: true })
  action!: IfThenAction;

  @Prop({ type: Number, required: true, default: 60, min: 5, max: 1440 })
  cooldownMinutes!: number;

  @Prop({ type: Boolean, required: true, default: true })
  enabled!: boolean;

  @Prop({ type: Date, default: null })
  lastTriggeredAt!: Date | null;
}

export const IfThenRuleSchema = SchemaFactory.createForClass(IfThenRule);
IfThenRuleSchema.index({ userId: 1, enabled: 1, 'trigger.type': 1 });
