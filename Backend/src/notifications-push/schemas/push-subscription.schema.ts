import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

@Schema({ collection: 'push_subscriptions', timestamps: true })
export class PushSubscription extends Document {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  @Prop({ type: String, required: true })
  endpoint!: string;

  @Prop({
    type: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    required: true,
    _id: false,
  })
  keys!: {
    p256dh: string;
    auth: string;
  };
}

export const PushSubscriptionSchema = SchemaFactory.createForClass(PushSubscription);
PushSubscriptionSchema.index({ userId: 1, endpoint: 1 }, { unique: true });
