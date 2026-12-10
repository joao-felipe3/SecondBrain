import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

/** O destino que cada pendência recebeu no "Encerrar o dia". */
export interface ClosingItemRecord {
  taskId: string;
  name: string;
  destination: 'anchor' | 'park' | 'archive' | 'split';
}

/** Um encerramento de dia (Fase 9, Fatia 6). Um por dia; fechar de novo devolve o primeiro e não mexe em nada. */
@Schema({ collection: 'day_closings', timestamps: true })
export class DayClosing extends Document {
  @Prop({ required: true, index: true })
  userId: string;

  /** Dia local (AAAA-MM-DD) que foi encerrado. */
  @Prop({ required: true })
  day: string;

  @Prop({ required: true })
  closedAt: Date;

  /** Versão rápida da manhã seguinte ("ontem ficou aberto"). */
  @Prop({ default: false })
  late: boolean;

  /** Tarefas preparadas para o "Eu de amanhã" (até 3) e o que foi feito de cada pendência. */
  @Prop({ type: [{ taskId: String, name: String, anchored: Boolean }], default: [], _id: false })
  prepared: Array<{ taskId: string; name: string; anchored: boolean }>;

  @Prop({ type: [{ taskId: String, name: String, destination: String }], default: [], _id: false })
  items: ClosingItemRecord[];
}

export const DayClosingSchema = SchemaFactory.createForClass(DayClosing);
DayClosingSchema.index({ userId: 1, day: 1 }, { unique: true });
