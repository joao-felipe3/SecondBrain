import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RiskDocument = Risk & Document;

/** Resposta escolhida pelo usuário para o risco */
export const RISK_RESPONSES = ['watch', 'habit', 'plan', 'once', 'accept'] as const;
export type RiskResponse = (typeof RISK_RESPONSES)[number];

@Schema({ timestamps: true })
export class Risk {
  @Prop({ required: true, type: Types.ObjectId })
  projectId!: Types.ObjectId;

  @Prop({ required: true })
  description!: string;

  @Prop({ required: true, min: 0, max: 100 })
  probability!: number; // 0-100 (%)

  @Prop({ required: true, min: 1, max: 5 })
  impact!: number; // 1-5 (escala de impacto)

  @Prop({
    required: true,
    enum: ['baixa', 'média', 'alta'],
  })
  severity!: 'baixa' | 'média' | 'alta';

  @Prop({ type: String, default: null })
  mitigationPlan?: string;

  /** Sinal observável de que o risco está acontecendo */
  @Prop({ type: String, default: null })
  trigger?: string;

  /** 'ai' = gerado pela avaliação (substituído ao reavaliar); 'manual' = criado pelo usuário */
  @Prop({ type: String, enum: ['ai', 'manual'], default: 'manual' })
  source?: 'ai' | 'manual';

  /** O que o usuário decidiu fazer com o risco (null = ainda não decidiu) */
  @Prop({ type: String, enum: [...RISK_RESPONSES, null], default: null })
  response?: RiskResponse | null;

  /** Resposta sugerida pela IA */
  @Prop({ type: String, default: null })
  suggestedResponse?: string;

  /** Sinal estruturado que o app acompanha (ver risk-signal.util.ts) */
  @Prop({ type: Object, default: null })
  signal?: { metric: string; threshold: number; weeks: number } | null;

  /** Pergunta manual: última resposta */
  @Prop({ type: Date, default: null })
  lastCheckAt?: Date | null;

  /** Pergunta manual respondida com "aconteceu" */
  @Prop({ type: Date, default: null })
  triggeredAt?: Date | null;

  /** Sinal disparado que o usuário disse já ter tratado */
  @Prop({ type: Date, default: null })
  handledAt?: Date | null;

  /** Risco aceito: quando voltar a olhar */
  @Prop({ type: Date, default: null })
  reviewAt?: Date | null;

  /** Tarefa recorrente criada por "Virar hábito" */
  @Prop({ type: String, default: null })
  habitTaskId?: string;

  /** Micro-tarefa criada a partir da ação de mitigação ("Virar tarefa") */
  @Prop({ type: String, default: null })
  taskId?: string;

  @Prop({
    required: true,
    enum: ['identificado', 'mitigando', 'resolvido', 'aceito'],
    default: 'identificado',
  })
  status!: 'identificado' | 'mitigando' | 'resolvido' | 'aceito';

  @Prop({ type: String, default: null })
  owner?: string; // URL para referência ao usuário/pessoa responsável

  @Prop({ type: Date, default: null })
  targetResolutionDate?: Date;
}

export const RiskSchema = SchemaFactory.createForClass(Risk);

// Índices para performance
RiskSchema.index({ projectId: 1, severity: 1 });
RiskSchema.index({ projectId: 1, status: 1 });
RiskSchema.index({ projectId: 1, createdAt: -1 });
