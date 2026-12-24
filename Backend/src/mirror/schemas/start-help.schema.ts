import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { AVOIDANCE_WAYS, type Way } from '../rules/debrief.util';
import { START_SITUATIONS, type StartSituation } from '../rules/start-learning.util';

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

  /** Em que situação a pessoa travou (Fase 16, item 14); vazio no que veio antes. */
  @Prop({ type: String, enum: [...START_SITUATIONS, null], default: null })
  situation?: StartSituation | null;

  /** O jeito que o app destacava, e com qual versão da regra. */
  @Prop({ type: String, enum: [...AVOIDANCE_WAYS, null], default: null })
  suggested?: Way | null;

  @Prop({ type: Number, default: null })
  version?: number | null;

  /** A pessoa zerou o placar: a resposta continua no Espelho, mas não ensina mais. */
  @Prop({ type: Boolean, default: false })
  forgotten?: boolean;
}

export const StartHelpSchema = SchemaFactory.createForClass(StartHelp);
StartHelpSchema.index({ userId: 1, taskId: 1, chosenAt: -1 });
StartHelpSchema.index({ userId: 1, chosenAt: -1 });
