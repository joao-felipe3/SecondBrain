import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

export type CriticalStrikeSource = 'checklist-step' | 'maker-clean' | 'github-push';

@Schema({ collection: 'critical_strike_logs', timestamps: true })
export class CriticalStrikeLog extends Document {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID })
  userId!: string;

  @Prop({ type: String, required: true })
  entityId!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  @Prop({ type: String, required: true })
  triggerKey!: string;

  @Prop({
    type: String,
    enum: ['checklist-step', 'maker-clean', 'github-push'],
    required: true,
  })
  source!: CriticalStrikeSource;

  @Prop({ type: Number, required: true })
  damage!: number;

  createdAt?: Date;
}

export const CriticalStrikeLogSchema = SchemaFactory.createForClass(CriticalStrikeLog);
CriticalStrikeLogSchema.index({ userId: 1, triggerKey: 1 }, { unique: true });
CriticalStrikeLogSchema.index({ userId: 1, entityId: 1, createdAt: -1 });
