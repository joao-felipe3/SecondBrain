import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

export type EmaCheckinDocument = HydratedDocument<EmaCheckin>;
export type EmaDimension = 'energy' | 'mood' | 'anxiety' | 'clarity';
export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

@Schema({ collection: 'ema_checkins', timestamps: true })
export class EmaCheckin {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  answers!: Partial<Record<EmaDimension, number>>;

  @Prop({ type: String, required: true, index: true })
  dayKey!: string;

  @Prop({ type: String, enum: ['morning', 'afternoon', 'evening', 'night'], required: true })
  dayPart!: DayPart;

  @Prop({ type: Date, default: () => new Date(), index: true })
  occurredAt!: Date;
}

export const EmaCheckinSchema = SchemaFactory.createForClass(EmaCheckin);
EmaCheckinSchema.index({ userId: 1, dayKey: -1, occurredAt: -1 });
