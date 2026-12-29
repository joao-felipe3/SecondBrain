import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class TutorMessageLinkSubdoc {
  @Prop({ type: String, required: true, trim: true, maxlength: 180 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 1000 })
  url!: string;
}

@Schema({ collection: 'study_tutor_messages', timestamps: true })
export class StudyTutorMessage {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, index: true })
  trackId!: string;

  @Prop({ type: String, default: null })
  moduleId!: string | null;

  @Prop({ type: String, enum: ['user', 'tutor'], required: true })
  role!: 'user' | 'tutor';

  @Prop({ type: String, required: true, maxlength: 6000 })
  content!: string;

  @Prop({ type: [String], default: [] })
  basis!: string[];

  @Prop({ type: [String], default: [] })
  followUpSuggestions!: string[];

  @Prop({ type: [TutorMessageLinkSubdoc], default: [] })
  links!: TutorMessageLinkSubdoc[];

  @Prop({ type: Boolean, default: false })
  usedWeb!: boolean;

  @Prop({ type: Boolean, default: false })
  usedAi!: boolean;

  createdAt?: Date;
}

export type StudyTutorMessageDocument = HydratedDocument<StudyTutorMessage>;
export const StudyTutorMessageSchema = SchemaFactory.createForClass(StudyTutorMessage);
StudyTutorMessageSchema.index({ userId: 1, trackId: 1, createdAt: 1 });
