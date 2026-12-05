import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export type EventFailureStatus = 'pending' | 'resolved' | 'gave_up';

/**
 * Falha de um ouvinte de domínio (Fase 7, item 1, P-04). Um documento por evento e ouvinte: a mesma falha de novo
 * soma tentativas em vez de duplicar. O evento fica gravado como estava, para reprocessar com `npm run events:replay`.
 */
@Schema({ collection: 'event_failures', timestamps: true })
export class EventFailure {
  @Prop({ required: true })
  eventName!: string;

  /** `Classe.método` do ouvinte. */
  @Prop({ required: true })
  listener!: string;

  @Prop({ required: true })
  eventId!: string;

  @Prop()
  userId?: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  payload!: Record<string, unknown>;

  @Prop({ type: { message: String, stack: String }, _id: false })
  lastError!: { message: string; stack?: string };

  @Prop({ required: true })
  attempts!: number;

  @Prop({ type: String, enum: ['pending', 'resolved', 'gave_up'], default: 'pending' })
  status!: EventFailureStatus;

  @Prop()
  lastAttemptAt?: Date;

  @Prop()
  resolvedAt?: Date;
}

export const EventFailureSchema = SchemaFactory.createForClass(EventFailure);
EventFailureSchema.index({ eventId: 1, listener: 1 }, { unique: true });
EventFailureSchema.index({ status: 1, createdAt: 1 });
