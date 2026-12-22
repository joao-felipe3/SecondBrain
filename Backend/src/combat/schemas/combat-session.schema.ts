import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { CombatFsmState } from '../rules/combat-fsm.util';

@Schema({ collection: 'combat_sessions', timestamps: true })
export class CombatSession extends Document {
  @Prop({ type: String, required: true, unique: true, default: DEFAULT_USER_ID })
  userId!: string;

  @Prop({ type: String, default: null })
  taskId!: string | null;

  @Prop({ type: String, default: null })
  projectId!: string | null;

  @Prop({ type: String, default: null })
  entityId!: string | null;

  @Prop({
    type: String,
    enum: ['IDLE', 'CHARGING', 'FLOW_STATE', 'INTERRUPTED'],
    default: 'IDLE',
  })
  state!: CombatFsmState;

  @Prop({ type: Date, default: null })
  startedAt!: Date | null;

  @Prop({ type: Date, default: null })
  lastTickAt!: Date | null;

  @Prop({ type: Date, default: null })
  interruptedAt!: Date | null;

  @Prop({ type: Number, default: 0 })
  focusedSeconds!: number;

  @Prop({ type: Number, default: 0 })
  damageDealt!: number;

  @Prop({ type: Number, default: 0 })
  lastDps!: number;

  @Prop({ type: Number, default: 0 })
  interruptionCount!: number;

  @Prop({ type: String, enum: ['focus', 'maker', 'sprint', null], default: null })
  focusKind!: 'focus' | 'maker' | 'sprint' | null;

  /** Boss Gate fechado: o foco corre, mas o chefe não leva dano. */
  @Prop({ type: Boolean, default: false })
  gateLocked!: boolean;

  @Prop({ type: [String], default: [] })
  gateReasons!: string[];

  /** Dia local em que o Escudo de Concentração já foi usado. */
  @Prop({ type: String, default: null })
  shieldUsedDay!: string | null;

  /** Distração que começou até aqui já foi cobrada, absorvida pelo Escudo ou caiu numa pausa. */
  @Prop({ type: Date, default: null })
  distractionsSettledAt!: Date | null;

  /** Quando o Guardião quebrou o foco por último: o registro manual da mesma distração não cobra de novo. */
  @Prop({ type: Date, default: null })
  guardianBrokeAt!: Date | null;

  /** A pessoa já registrou à mão essa mesma distração: o próximo registro é de outra. */
  @Prop({ type: Boolean, default: false })
  guardianBreakMatched!: boolean;

  /** Quantas interrupções o Escudo absorveu em `shieldUsedDay`. */
  @Prop({ type: Number, default: 0 })
  shieldUses!: number;
}

export const CombatSessionSchema = SchemaFactory.createForClass(CombatSession);
CombatSessionSchema.plugin(trackChanges('combat'));
