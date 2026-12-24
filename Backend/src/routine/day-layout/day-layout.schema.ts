import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';

/** Uma missão numa janela livre do dia. */
export interface DayPlacement {
  taskId: string;
  /** Posição da janela na lista do orçamento do dia. */
  window: number;
}

/** Como a pessoa distribuiu as missões no dia (Fase 17, item 42). Um por dia; a última gravação vale. */
@Schema({ collection: 'day_layouts', timestamps: true })
export class DayLayout extends Document {
  @Prop({ required: true })
  userId: string;

  /** Dia local (AAAA-MM-DD). */
  @Prop({ required: true })
  day: string;

  /** Em lista, e não em objeto, porque a ordem é a das missões dentro da janela. */
  @Prop({ type: [{ taskId: String, window: Number }], default: [], _id: false })
  placements: DayPlacement[];

  /** "Atrasei, reorganizar": minuto a partir do qual o dia foi refeito. */
  @Prop({ type: Number, default: null })
  resumeAt: number | null;

  updatedAt?: Date;
}

export const DayLayoutSchema = SchemaFactory.createForClass(DayLayout);
DayLayoutSchema.index({ userId: 1, day: 1 }, { unique: true });
DayLayoutSchema.plugin(trackChanges('day-layout'));
