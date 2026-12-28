import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import type { DopamineCategoryConfig } from '../rules/dopamine-sources.util';
import type { GuardianEscalationConfig } from '../rules/daily-escalation.util';
import type { GuardianSchedule } from '../rules/guardian-schedule.util';

/** Bloqueio suave (Fase 13, item 9): "deixar passar" fica sempre a um clique. */
export interface GuardianSoftBlock {
  focus: boolean;
  breaks: boolean;
}

export const DEFAULT_SOFT_BLOCK: GuardianSoftBlock = { focus: true, breaks: true };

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

  /** Handles e IDs cadastrados que ficam livres durante a trava do YouTube. */
  @Prop({ type: [String], default: [] })
  studyChannels!: string[];

  /** Opt-in: guardar também o domínio ou o app de cada sinal. URL e título de janela nunca são guardados. */
  @Prop({ type: Boolean, default: false })
  shareDetails!: boolean;

  /** Quando ele pode intervir; `null` = padrão, pela rotina. */
  @Prop({ type: Object, default: null })
  schedule!: GuardianSchedule | null;

  /** Cobrir as fontes durante o foco e as pausas do cronômetro; `null` = padrão, os dois. */
  @Prop({ type: Object, default: null })
  softBlock!: GuardianSoftBlock | null;

  /** Escalada no dia (Fase 13, item 15): desligada por padrão. */
  @Prop({ type: Object, default: null })
  escalation!: GuardianEscalationConfig | null;

  /** Dia local (`AAAA-MM-DD`) em que a emergência liberou a escalada até o fim do dia. */
  @Prop({ type: String, default: null })
  escalationReleasedDay!: string | null;
}

export const GuardianConfigSchema = SchemaFactory.createForClass(GuardianConfig);
GuardianConfigSchema.plugin(trackChanges('monitoring'));
