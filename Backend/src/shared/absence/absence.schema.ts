import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { trackChanges } from '../live/change-feed';
import { ABSENCE_KINDS, type AbsenceKind } from './absence.util';

/** Um período "de tal dia a tal dia" que toda regra consulta (Fase 17B, item 22). */
@Schema({ collection: 'absences', timestamps: true })
export class Absence {
  @Prop({ required: true })
  userId!: string;

  /** Dias locais (AAAA-MM-DD), os dois incluídos. */
  @Prop({ required: true })
  from!: string;

  @Prop({ required: true })
  to!: string;

  @Prop({ type: String, enum: ABSENCE_KINDS, required: true })
  kind!: AbsenceKind;
}

export const AbsenceSchema = SchemaFactory.createForClass(Absence);
AbsenceSchema.index({ userId: 1, from: 1 });
AbsenceSchema.plugin(trackChanges('absence'));
