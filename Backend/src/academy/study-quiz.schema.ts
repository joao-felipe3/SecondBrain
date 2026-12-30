import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import {
  QUIZ_QUESTION_KINDS,
  QUIZ_STATUSES,
  QUIZ_VERDICTS,
  type QuizQuestionKind,
  type QuizStatus,
  type QuizVerdict,
} from './academy-practice.rules';

@Schema({ _id: false })
export class QuizQuestionSubdoc {
  @Prop({ type: String, required: true, maxlength: 40 })
  id!: string;

  @Prop({ type: String, enum: QUIZ_QUESTION_KINDS, required: true })
  kind!: QuizQuestionKind;

  @Prop({ type: String, required: true, maxlength: 600 })
  prompt!: string;

  @Prop({ type: [String], default: [] })
  options!: string[];

  @Prop({ type: Number, default: null })
  correctIndex!: number | null;

  @Prop({ type: String, default: '', maxlength: 1500 })
  modelAnswer!: string;

  @Prop({ type: String, default: '', maxlength: 800 })
  explanation!: string;

  @Prop({ type: String, default: null, maxlength: 30 })
  codeLanguage!: string | null;
}

@Schema({ _id: false })
export class QuizAnswerSubdoc {
  @Prop({ type: String, required: true, maxlength: 40 })
  questionId!: string;

  @Prop({ type: Number, default: null })
  choiceIndex!: number | null;

  @Prop({ type: String, default: '', maxlength: 4000 })
  text!: string;
}

@Schema({ _id: false })
export class QuizResultSubdoc {
  @Prop({ type: String, required: true, maxlength: 40 })
  questionId!: string;

  @Prop({ type: String, enum: QUIZ_VERDICTS, required: true })
  verdict!: QuizVerdict;

  @Prop({ type: Number, default: null })
  scorePercent!: number | null;

  @Prop({ type: String, default: '', maxlength: 600 })
  comment!: string;
}

@Schema({ collection: 'study_quizzes', timestamps: true })
export class StudyQuiz {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, index: true })
  trackId!: string;

  @Prop({ type: String, required: true, maxlength: 64 })
  moduleId!: string;

  @Prop({ type: String, required: true, maxlength: 160 })
  moduleTitle!: string;

  @Prop({ type: String, enum: ['ai', 'rule'], required: true, default: 'rule' })
  source!: 'ai' | 'rule';

  @Prop({ type: String, enum: QUIZ_STATUSES, required: true, default: 'open' })
  status!: QuizStatus;

  @Prop({ type: Boolean, default: false })
  includeCode!: boolean;

  @Prop({ type: [QuizQuestionSubdoc], default: [] })
  questions!: QuizQuestionSubdoc[];

  @Prop({ type: [QuizAnswerSubdoc], default: [] })
  answers!: QuizAnswerSubdoc[];

  @Prop({ type: [QuizResultSubdoc], default: [] })
  results!: QuizResultSubdoc[];

  @Prop({ type: Number, default: null })
  scorePercent!: number | null;

  @Prop({ type: Date, default: null })
  gradedAt!: Date | null;

  createdAt?: Date;
}

export type StudyQuizDocument = HydratedDocument<StudyQuiz>;
export const StudyQuizSchema = SchemaFactory.createForClass(StudyQuiz);
StudyQuizSchema.index({ userId: 1, trackId: 1, createdAt: -1 });
