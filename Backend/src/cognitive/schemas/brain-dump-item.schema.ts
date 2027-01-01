import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

export type BrainDumpItemDocument = HydratedDocument<BrainDumpItem>;
export type BrainDumpSource = 'manual' | 'focus-intrusion';
export type BrainDumpStatus = 'inbox' | 'converted' | 'archived';
export type BrainDumpTargetType = 'task' | 'note' | 'parking-lot';

/** Cabe um trecho compartilhado de outro app. O mesmo número está no app Android (`CaptureRules`). */
export const BRAIN_DUMP_MAX = 2000;

@Schema({ collection: 'brain_dump_items', timestamps: true })
export class BrainDumpItem {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: BRAIN_DUMP_MAX })
  text!: string;

  @Prop({ type: String, enum: ['manual', 'focus-intrusion'], default: 'manual' })
  source!: BrainDumpSource;

  @Prop({ type: String, enum: ['inbox', 'converted', 'archived'], default: 'inbox' })
  status!: BrainDumpStatus;

  @Prop({ type: String, enum: ['task', 'note', 'parking-lot'], default: null })
  convertedToType!: BrainDumpTargetType | null;

  @Prop({ type: String, default: null })
  convertedToId!: string | null;

  @Prop({ type: Date, default: null })
  convertedAt!: Date | null;

  /** Id criado no aparelho que anotou; ausente nas anotações antigas. */
  @Prop({ type: String })
  clientId?: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const BrainDumpItemSchema = SchemaFactory.createForClass(BrainDumpItem);
BrainDumpItemSchema.index({ userId: 1, status: 1, createdAt: -1 });
BrainDumpItemSchema.index(
  { userId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } },
);
