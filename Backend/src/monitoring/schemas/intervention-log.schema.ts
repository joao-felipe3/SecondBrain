import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { DopamineCategoryId } from '../rules/dopamine-sources.util';
import {
  INTERVENTION_ACTION_TYPES,
  INTERVENTION_ORIGINS,
  INTERVENTION_STATUSES,
  INTERVENTION_TRIGGER_TYPES,
  type InterventionActionType,
  type InterventionOrigin,
  type InterventionStatus,
  type InterventionTriggerType,
} from '../rules/intervention-types';

export type { InterventionStatus };

export type InterventionLogDocument = HydratedDocument<InterventionLog>;

@Schema({ collection: 'intervention_logs', timestamps: true })
export class InterventionLog {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  /** Quem criou: o app, o Guardião (Fase 13) ou os vitais (Fase 14). */
  @Prop({ type: String, enum: INTERVENTION_ORIGINS, default: 'app' })
  origin!: InterventionOrigin;

  @Prop({ type: String, default: null })
  ruleId!: string | null;

  @Prop({
    type: String,
    enum: INTERVENTION_TRIGGER_TYPES,
    required: true,
  })
  triggerType!: InterventionTriggerType;

  @Prop({
    type: String,
    enum: INTERVENTION_ACTION_TYPES,
    required: true,
  })
  actionType!: InterventionActionType;

  @Prop({ type: String, required: true, maxlength: 100 })
  title!: string;

  @Prop({ type: String, required: true, maxlength: 240 })
  message!: string;

  @Prop({ type: String, default: null })
  suggestedTaskId!: string | null;

  @Prop({ type: String, default: null })
  suggestedTaskName!: string | null;

  @Prop({ type: Number, required: true, default: 5 })
  sprintMinutes!: number;

  @Prop({
    type: String,
    enum: INTERVENTION_STATUSES,
    default: 'pending',
    index: true,
  })
  status!: InterventionStatus;

  @Prop({ type: Date, default: null })
  snoozedUntil!: Date | null;

  /** Id dado pelo cliente do Guardião: um reenvio não vira outro registro. */
  @Prop({ type: String, default: null })
  clientEventId!: string | null;

  /** O contrato de foco em que isto aconteceu. */
  @Prop({ type: String, default: null })
  contractId!: string | null;

  /** Categoria de dopamina quando veio de uma escolha do Guardião (usada na escalada no dia). */
  @Prop({ type: String, default: null })
  dopamineCategory!: DopamineCategoryId | null;

  @Prop({ type: Boolean, default: false })
  activeCombatWarning!: boolean;

  @Prop({ type: Date, default: () => new Date(), index: true })
  occurredAt!: Date;

  /** Do `timestamps`: a última vez que ele se abriu, foi adiado ou respondido. */
  updatedAt!: Date;
}

export const InterventionLogSchema = SchemaFactory.createForClass(InterventionLog);
InterventionLogSchema.index({ userId: 1, status: 1, occurredAt: -1 });
InterventionLogSchema.index({ contractId: 1 });
InterventionLogSchema.plugin(trackChanges('monitoring'));
