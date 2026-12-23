import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { BEST_TIMES, GOAL_MAX, LIMITS, type BestTime, type Limit } from '../rules/self-profile.util';

/** O que a pessoa contou de si, um documento por pessoa. Nada daqui vai para a IA (ADR-030). */
@Schema({ collection: 'self_profiles', timestamps: true })
export class SelfProfile extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, maxlength: GOAL_MAX, default: null })
  goal!: string | null;

  @Prop({ type: [String], enum: LIMITS, default: [] })
  limits!: Limit[];

  @Prop({ type: String, enum: [...BEST_TIMES, null], default: null })
  bestTime!: BestTime | null;
}

export const SelfProfileSchema = SchemaFactory.createForClass(SelfProfile);
