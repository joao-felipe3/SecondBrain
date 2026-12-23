import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { AVOIDANCE_WAYS, type Way } from '../rules/debrief.util';

/** Cada vez que a pessoa usou, ou dispensou, a ajuda para começar. Só categorias: o passo que ela escreve não vem. */
@Schema({ collection: 'start_helps', timestamps: true })
export class StartHelp extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  @Prop({ type: String, enum: [...AVOIDANCE_WAYS, null], default: null })
  way!: Way | null;

  @Prop({ type: Boolean, default: null })
  helped!: boolean | null;

  @Prop({ type: Number, required: true })
  postponeCount!: number;

  @Prop({ type: Date, required: true })
  chosenAt!: Date;
}

export const StartHelpSchema = SchemaFactory.createForClass(StartHelp);
StartHelpSchema.index({ userId: 1, taskId: 1, chosenAt: -1 });
StartHelpSchema.index({ userId: 1, chosenAt: -1 });
