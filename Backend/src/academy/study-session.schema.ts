import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { COPING_USED_VALUES, type CopingUsed } from './academy-focus.rules';

@Schema({ collection: 'study_sessions', timestamps: true })
export class StudySession {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, index: true })
  trackId!: string;

  @Prop({ type: String, required: true, index: true, maxlength: 64 })
  moduleId!: string;

  @Prop({ type: String, required: true, maxlength: 160 })
  moduleTitle!: string;

  @Prop({ type: Date, required: true })
  startedAt!: Date;

  @Prop({ type: Date, required: true })
  endedAt!: Date;

  @Prop({ type: Number, required: true, min: 1, max: 360 })
  durationMinutes!: number;

  @Prop({ type: Number, default: 0, min: 0, max: 20 })
  pomodorosCompleted!: number;

  @Prop({ type: Number, default: null, min: 1, max: 10 })
  rpe!: number | null;

  @Prop({ type: Boolean, default: false })
  stuckSignal!: boolean;

  @Prop({ type: String, default: '', maxlength: 8000 })
  notes!: string;

  @Prop({ type: String, enum: COPING_USED_VALUES, default: 'none' })
  copingUsed!: CopingUsed;

  /** Minutos que entraram no projeto de estudo. `null`: ainda não entraram, ou a trilha não é de projeto. */
  @Prop({ type: Number, default: null })
  countedMinutes!: number | null;

  createdAt?: Date;
}

export type StudySessionDocument = HydratedDocument<StudySession>;
export const StudySessionSchema = SchemaFactory.createForClass(StudySession);
StudySessionSchema.index({ userId: 1, trackId: 1, moduleId: 1, endedAt: -1 });
