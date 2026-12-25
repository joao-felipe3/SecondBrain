import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { trackChanges } from '../shared/live/change-feed';

@Schema()
export class WeekPriority {
  _id!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 140 })
  name!: string;

  /** A tarefa escolhida, ou `null` quando a pessoa escreveu com as próprias palavras. */
  @Prop({ type: String, default: null })
  taskId!: string | null;

  /** Só vale sem `taskId`: com tarefa, quem diz é a própria tarefa. */
  @Prop({ type: Boolean, default: false })
  done!: boolean;
}

/** As prioridades escolhidas na última Revisão da semana (Fase 17B, item 11). Uma lista por pessoa. */
@Schema({ collection: 'week_priorities', timestamps: true })
export class WeekPriorities {
  @Prop({ required: true, unique: true })
  userId!: string;

  /** Dia local (AAAA-MM-DD) da escolha. */
  @Prop({ required: true })
  chosenOn!: string;

  @Prop({ type: [SchemaFactory.createForClass(WeekPriority)], default: [] })
  items!: WeekPriority[];
}

export const WeekPrioritiesSchema = SchemaFactory.createForClass(WeekPriorities);
WeekPrioritiesSchema.plugin(trackChanges('week-priorities'));
