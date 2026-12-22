import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import type { DopamineCategoryConfig } from '../rules/dopamine-sources.util';
import type { GuardianSchedule } from '../rules/guardian-schedule.util';

/**
 * Configuração do Guardião do OS (Fase 13). Fica no backend, e não no cliente desktop, para o Guardião Mobile da
 * Fase 17 só sincronizar (item 21).
 */
@Schema({ collection: 'guardian_configs', timestamps: true })
export class GuardianConfig extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: [Object], default: [] })
  categories!: DopamineCategoryConfig[];

  /** Opt-in: guardar também o domínio ou o app de cada sinal. URL e título de janela nunca são guardados. */
  @Prop({ type: Boolean, default: false })
  shareDetails!: boolean;

  /** Quando ele pode intervir; `null` = padrão, pela rotina. */
  @Prop({ type: Object, default: null })
  schedule!: GuardianSchedule | null;
}

export const GuardianConfigSchema = SchemaFactory.createForClass(GuardianConfig);
GuardianConfigSchema.plugin(trackChanges('monitoring'));
