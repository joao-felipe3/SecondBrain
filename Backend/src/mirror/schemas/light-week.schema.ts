import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const LIGHT_WEEK_STATUSES = ['accepted', 'declined', 'ended'] as const;
export type LightWeekStatus = (typeof LIGHT_WEEK_STATUSES)[number];

/** A última escolha sobre a semana leve. Até `to`, a sugestão não volta. */
@Schema({ collection: 'light_weeks', timestamps: true })
export class LightWeek extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, enum: LIGHT_WEEK_STATUSES, required: true })
  status!: LightWeekStatus;

  /** Dias locais (AAAA-MM-DD), os dois incluídos. */
  @Prop({ type: String, required: true })
  from!: string;

  @Prop({ type: String, required: true })
  to!: string;
}

export const LightWeekSchema = SchemaFactory.createForClass(LightWeek);
