import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

export type WoopPlanDocument = HydratedDocument<WoopPlan>;
export type WoopGenerationSource = 'ai' | 'local' | 'manual';

@Schema({ collection: 'woop_plans', timestamps: true })
export class WoopPlan {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, default: null })
  projectId!: string | null;

  @Prop({ type: String, default: null })
  taskId!: string | null;

  @Prop({ type: String, required: true, trim: true, maxlength: 240 })
  wish!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 300 })
  outcome!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 300 })
  obstacle!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 200 })
  planIf!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 220 })
  planThen!: string;

  @Prop({ type: String, enum: ['ai', 'local', 'manual'], default: 'local' })
  generationSource!: WoopGenerationSource;

  @Prop({ type: String, default: null })
  linkedRuleId!: string | null;

  @Prop({ type: String, default: '' })
  dayKey!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const WoopPlanSchema = SchemaFactory.createForClass(WoopPlan);
WoopPlanSchema.index({ userId: 1, projectId: 1, taskId: 1 }, { unique: true });
