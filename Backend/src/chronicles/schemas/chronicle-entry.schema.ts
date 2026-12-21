import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

export type ChronicleEntryKind =
  'victory' | 'epilogue' | 'relic' | 'bard-weekly' | 'mentor-note' | 'milestone';

@Schema({ collection: 'chronicle_entries', timestamps: true })
export class ChronicleEntry extends Document {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({
    type: String,
    enum: ['victory', 'epilogue', 'relic', 'bard-weekly', 'mentor-note', 'milestone'],
    required: true,
  })
  kind!: ChronicleEntryKind;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, required: true })
  body!: string;

  @Prop({ type: String, default: null })
  projectId!: string | null;

  @Prop({ type: String, enum: ['ai', 'local'], default: 'local' })
  generationSource!: 'ai' | 'local';

  @Prop({ type: Object, default: {} })
  metadata!: Record<string, unknown>;

  createdAt?: Date;
}

export const ChronicleEntrySchema = SchemaFactory.createForClass(ChronicleEntry);
ChronicleEntrySchema.index({ userId: 1, createdAt: -1 });
