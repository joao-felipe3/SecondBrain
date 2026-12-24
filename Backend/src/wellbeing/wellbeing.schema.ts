import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../shared/live/change-feed';

export const WELLBEING_KINDS = ['weight', 'exercise', 'energy'] as const;
export type WellbeingKind = (typeof WELLBEING_KINDS)[number];

/**
 * Um registro de peso, exercício ou energia (Fase 17, item 42). É dado de saúde: só a rota `/wellbeing` o lê, e ele não
 * vai para a IA nem para o log.
 */
@Schema({ collection: 'wellbeing_entries' })
export class WellbeingEntry extends Document {
  @Prop({ required: true })
  userId: string;

  /** O id criado no aparelho: enviar de novo não duplica. */
  @Prop({ required: true })
  entryId: string;

  /** Instante do registro (ms desde 1970), como o aparelho guarda. */
  @Prop({ required: true })
  at: number;

  @Prop({ type: String, required: true, enum: WELLBEING_KINDS })
  kind: WellbeingKind;

  /** Peso em kg, minutos de exercício ou energia de 0 a 100. */
  @Prop({ required: true })
  value: number;

  @Prop({ type: String })
  activity?: string;

  @Prop({ type: String })
  source?: string;
}
export const WellbeingEntrySchema = SchemaFactory.createForClass(WellbeingEntry);
WellbeingEntrySchema.index({ userId: 1, entryId: 1 }, { unique: true });
WellbeingEntrySchema.index({ userId: 1, kind: 1, at: 1 });
WellbeingEntrySchema.plugin(trackChanges('wellbeing'));

/** O corpo do herói segue os registros? E a partir de que peso? */
@Schema({ collection: 'wellbeing_settings' })
export class WellbeingSettings extends Document {
  @Prop({ required: true, unique: true })
  userId: string;

  @Prop({ default: false })
  bodyFollowsLogs: boolean;

  @Prop({ type: Number, default: null })
  baselineKg: number | null;
}
export const WellbeingSettingsSchema = SchemaFactory.createForClass(WellbeingSettings);
WellbeingSettingsSchema.plugin(trackChanges('wellbeing'));
