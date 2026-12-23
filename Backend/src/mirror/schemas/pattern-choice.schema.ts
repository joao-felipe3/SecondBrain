import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const PATTERN_CHOICES = ['rule', 'dismissed'] as const;
export type PatternChoiceStatus = (typeof PATTERN_CHOICES)[number];

/** O que a pessoa decidiu sobre um padrão. O padrão em si é sempre recalculado. */
@Schema({ collection: 'pattern_choices', timestamps: true })
export class PatternChoice extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  key!: string;

  @Prop({ type: String, enum: PATTERN_CHOICES, required: true })
  status!: PatternChoiceStatus;

  /** A regra criada em `if_then_rules`. */
  @Prop({ type: String, default: null })
  ruleId!: string | null;

  @Prop({ type: Date, required: true })
  chosenAt!: Date;
}

export const PatternChoiceSchema = SchemaFactory.createForClass(PatternChoice);
PatternChoiceSchema.index({ userId: 1, key: 1 }, { unique: true });
