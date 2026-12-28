import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import type { DopamineCategoryId } from '../rules/dopamine-sources.util';
import {
  CONTRACT_APP_ACTIONS,
  CONTRACT_OUTCOMES,
  DEFAULT_CONTRACT_APP_ACTION,
  type BreachKind,
  type ContractAppAction,
  type ContractOutcome,
  type FrozenLists,
} from '../rules/focus-contract.util';

export interface ContractBreach {
  kind: BreachKind;
  at: Date;
  /** Id dado pelo cliente: um reenvio não vira outra quebra. */
  clientEventId: string;
}

/**
 * Um contrato de foco (Fase 13, item 12). As condições de saída ficam nele, como a pessoa aceitou: não dá para
 * afrouxar com ele valendo.
 */
@Schema({ collection: 'focus_contracts', timestamps: true })
export class FocusContract extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: Date, required: true })
  startsAt!: Date;

  @Prop({ type: Date, required: true })
  endsAt!: Date;

  @Prop({ type: [String], required: true })
  categories!: DopamineCategoryId[];

  /** O que fazer com apps da lista no bloqueio duro: minimizar ou pedir fechamento normal (`WM_CLOSE`). */
  @Prop({ type: String, enum: [...CONTRACT_APP_ACTIONS], default: DEFAULT_CONTRACT_APP_ACTION })
  appAction?: ContractAppAction;

  /** `null` até ele começar: um contrato agendado leva as listas do dia em que vale. */
  @Prop({ type: Object, default: null })
  frozen!: FrozenLists | null;

  @Prop({ type: Number, required: true })
  waitMinutes!: number;

  @Prop({ type: Number, required: true })
  weeklyExitLimit!: number;

  @Prop({ type: Date, default: null })
  exitRequestedAt!: Date | null;

  @Prop({ type: String, enum: [...CONTRACT_OUTCOMES, null], default: null })
  outcome!: ContractOutcome | null;

  /** Só quando acabou antes de `endsAt`. */
  @Prop({ type: Date, default: null })
  endedAt!: Date | null;

  @Prop({ type: String, default: null, maxlength: 200 })
  endReason!: string | null;

  @Prop({ type: [Object], default: [] })
  breaches!: ContractBreach[];

  /** Quando o Guardião do computador buscou este contrato já valendo. Sem isso, nada foi coberto e não há bônus. */
  @Prop({ type: Date, default: null })
  guardianSeenAt!: Date | null;

  /** XP pago por cumprir (item 16); `null` enquanto não foi acertado. */
  @Prop({ type: Number, default: null })
  bonusXp!: number | null;
}

export const FocusContractSchema = SchemaFactory.createForClass(FocusContract);
FocusContractSchema.index({ userId: 1, endsAt: -1 });
FocusContractSchema.plugin(trackChanges('monitoring'));
