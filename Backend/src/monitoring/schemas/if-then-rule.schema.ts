import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { DOPAMINE_CATEGORY_IDS, type DopamineCategoryId } from '../rules/dopamine-sources.util';
import {
  RULE_ACTION_TYPES,
  RULE_TRIGGER_TYPES,
  type IfThenActionType,
  type IfThenTriggerType,
} from '../rules/intervention-types';

export type IfThenRuleDocument = HydratedDocument<IfThenRule>;

export type { IfThenActionType, IfThenTriggerType };

export interface IfThenTrigger {
  type: IfThenTriggerType;
  minPostpones?: number;
  hhmm?: string;
  minStreak?: number;
  maxRating?: number;
  /** Só nos gatilhos de dopamina; sem ela, vale para qualquer categoria. */
  category?: DopamineCategoryId;
  /** `dopamine-quota`: a partir de quantos % da cota (padrão 80). */
  quotaPercent?: number;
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
      enum: RULE_TRIGGER_TYPES,
      required: true,
    },
    minPostpones: { type: Number, required: false },
    hhmm: { type: String, required: false },
    minStreak: { type: Number, required: false },
    maxRating: { type: Number, required: false },
    category: { type: String, enum: DOPAMINE_CATEGORY_IDS, required: false },
    quotaPercent: { type: Number, required: false },
  },
  { _id: false },
);

const ActionSchema = new MongooseSchema(
  {
    type: {
      type: String,
      enum: RULE_ACTION_TYPES,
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
