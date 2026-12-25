import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { trackChanges } from '../shared/live/change-feed';

export const DUE_KINDS = ['document', 'bill', 'subscription', 'home', 'car', 'other'] as const;
export type DueKind = (typeof DUE_KINDS)[number];

export const DUE_LIMITS = {
  name: 80,
  note: 500,
  everyMonths: 240,
  noticeDays: 365,
  items: 300,
} as const;

/**
 * Registro com vencimento (Fase 17B, item 9): documentos, contas, assinaturas, casa e carro num cadastro só. Não guarda
 * valor nem saldo: é um lembrete do dia, não controle financeiro.
 */
@Schema({ collection: 'due_items', timestamps: true })
export class DueItem {
  _id!: Types.ObjectId;

  @Prop({ required: true, index: true })
  userId!: string;

  @Prop({ required: true, trim: true, maxlength: DUE_LIMITS.name })
  name!: string;

  @Prop({ required: true, enum: DUE_KINDS })
  kind!: DueKind;

  /** Dia local (AAAA-MM-DD). */
  @Prop({ required: true })
  dueOn!: string;

  /** De quantos em quantos meses volta; `null`: uma vez só. */
  @Prop({ type: Number, default: null })
  everyMonths!: number | null;

  /** O dia do mês em que a série cai, mesmo depois de um mês mais curto. */
  @Prop({ required: true })
  dayOfMonth!: number;

  /** Quantos dias antes avisar. No dia, avisa de novo se ainda estiver em aberto. */
  @Prop({ required: true })
  noticeDays!: number;

  @Prop({ type: String, default: null, maxlength: DUE_LIMITS.note })
  note!: string | null;

  /** O último dia em que foi resolvido. Sem repetição, é o fim do registro. */
  @Prop({ type: String, default: null })
  doneOn!: string | null;

  /** O que já foi avisado: "AAAA-MM-DD:ahead" ou "AAAA-MM-DD:day", com o vencimento a que se refere. */
  @Prop({ type: String, default: null })
  noticed!: string | null;

  /** Como estava antes do último "resolvido", para o "Desfazer". */
  @Prop({
    type: { _id: false, dueOn: String, doneOn: String, noticed: String },
    default: null,
  })
  before!: Pick<DueItem, 'dueOn' | 'doneOn' | 'noticed'> | null;
}

export const DueItemSchema = SchemaFactory.createForClass(DueItem);
DueItemSchema.plugin(trackChanges('due-items'));
