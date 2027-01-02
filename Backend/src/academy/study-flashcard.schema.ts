import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { FLASHCARD_SOURCES, type FlashcardSource } from './academy-practice.rules';
import { DEFAULT_EASE, REVIEW_GRADES, type ReviewGrade } from './academy-srs.rules';

@Schema({ _id: false })
export class FlashcardSrsSubdoc {
  @Prop({ type: Number, required: true, default: DEFAULT_EASE })
  easeFactor!: number;

  @Prop({ type: Number, required: true, default: 0 })
  intervalDays!: number;

  @Prop({ type: Number, required: true, default: 0 })
  repetitions!: number;

  @Prop({ type: Number, required: true, default: 0 })
  lapses!: number;

  @Prop({ type: Date, default: null })
  lastReviewedAt!: Date | null;

  @Prop({ type: String, enum: [...REVIEW_GRADES, null], default: null })
  lastGrade!: ReviewGrade | null;
}

@Schema({ collection: 'study_flashcards', timestamps: true })
export class StudyFlashcard {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, index: true })
  trackId!: string;

  @Prop({ type: String, default: null })
  moduleId!: string | null;

  @Prop({ type: String, required: true, trim: true, maxlength: 300 })
  front!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 800 })
  back!: string;

  @Prop({ type: String, enum: FLASHCARD_SOURCES, required: true, default: 'manual' })
  source!: FlashcardSource;

  /** A nota de onde o cartão saiu (item 17). O texto é dele: mudar a nota não muda o cartão. */
  @Prop({ type: String, default: null })
  noteId!: string | null;

  @Prop({ type: Date, required: true, index: true })
  dueAt!: Date;

  @Prop({ type: FlashcardSrsSubdoc, required: true })
  srs!: FlashcardSrsSubdoc;

  createdAt?: Date;
}

export type StudyFlashcardDocument = HydratedDocument<StudyFlashcard>;
export const StudyFlashcardSchema = SchemaFactory.createForClass(StudyFlashcard);
StudyFlashcardSchema.index({ userId: 1, trackId: 1, dueAt: 1 });
