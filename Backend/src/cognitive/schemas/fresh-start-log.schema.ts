import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

export type FreshStartLogDocument = HydratedDocument<FreshStartLog>;
export type FreshStartMilestoneType = 'monday' | 'month-start' | 'post-holiday' | 'comeback' | 'manual';
export type FreshStartStatus = 'applied' | 'dismissed';

@Schema({ collection: 'fresh_start_logs', timestamps: true })
export class FreshStartLog {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, required: true })
  dayKey!: string;

  @Prop({
    type: String,
    enum: ['monday', 'month-start', 'post-holiday', 'comeback', 'manual'],
    required: true,
  })
  milestoneType!: FreshStartMilestoneType;

  @Prop({ type: String, enum: ['applied', 'dismissed'], required: true })
  status!: FreshStartStatus;

  @Prop({ type: [String], default: [] })
  archivedTaskIds!: string[];

  @Prop({ type: [String], default: [] })
  focusTaskIds!: string[];

  @Prop({ type: Boolean, default: false })
  gentleResetApplied!: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}

export const FreshStartLogSchema = SchemaFactory.createForClass(FreshStartLog);
FreshStartLogSchema.index({ userId: 1, dayKey: 1 }, { unique: true });
