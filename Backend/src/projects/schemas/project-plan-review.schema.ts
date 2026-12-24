import { SchemaFactory, Prop, Schema } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProjectPlanReviewDocument = ProjectPlanReview & Document;

export type PlanDiffAction = 'add' | 'remove' | 'resize' | 'reorder';
export type PlanDiffDecision = 'pending' | 'accepted' | 'rejected' | 'skipped';

/** Uma mudança proposta pela revisão do plano. O plano só muda quando o usuário aceita. */
export interface PlanDiff {
  id: string;
  action: PlanDiffAction;
  /** Pacote existente (remove, resize, reorder) */
  packageId?: string;
  /** Caminho "Entrega > Pacote" do pacote existente, para a tela mostrar sem buscar */
  packageName?: string;
  /** Horas de hoje do pacote (resize), para mostrar "de X para Y" */
  fromHours?: number;
  /** Pacote novo (add) */
  name?: string;
  /** Entrega onde o pacote novo entra (add) */
  parentName?: string;
  hours?: number;
  /** Posição, de 1 em diante, dentro da entrega (reorder) */
  position?: number;
  reason: string;
  evidence: string;
  decision: PlanDiffDecision;
}

/** Cada revisão guarda o que foi proposto e o que o usuário decidiu: recusas não voltam na revisão seguinte. */
@Schema({ timestamps: true, collection: 'project_plan_reviews' })
export class ProjectPlanReview {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Project', index: true })
  projectId!: Types.ObjectId;

  // sem `required`: a Mongoose trata '' como ausente, e a pesquisa da criação grava sem resumo
  @Prop({ default: '' })
  summary!: string;

  @Prop({ type: [Object], default: [] })
  diffs!: PlanDiff[];

  /** 'plan': revisão pelos dados do projeto. Os demais guardam uma pesquisa na web: 'method' (melhor método), 'premortem' (motivos reais de falha), 'norms' (requisitos legais e logísticos), 'calibration' (quanto tempo executores reais levam). */
  @Prop({ default: 'plan' })
  kind!: 'plan' | 'method' | 'premortem' | 'norms' | 'calibration' | 'curriculum';

  /** Calibração: faixa de horas que executores reais levam (otimista, provável, pessimista), tirada da pesquisa */
  @Prop({ type: Object })
  estimate?: { optimisticHours: number; likelyHours: number; pessimisticHours: number; basis: string };

  /** Pesquisa de método: o resumo do que a web diz, e as fontes que a busca registrou */
  @Prop({ default: '' })
  method!: string;

  /** true só no registro criado por uma busca na web de verdade (conta no teto diário); os que reaproveitam o texto, não */
  @Prop({ default: false })
  fresh!: boolean;

  /** Foco da consulta individual quando uma pesquisa de currículo é dividida em várias buscas. */
  @Prop()
  researchFocus?: string;

  /** Pesquisa profunda ainda em andamento no Google: retomada por este id, sem pagar outra. */
  @Prop({ type: Object })
  deepTask?: { id: string; model: string; startedAt: Date };

  @Prop({ type: [Object], default: [] })
  sources!: { title: string; url: string; mentions?: number }[];

  /** Conteúdo textual extraído das fontes registradas; cache interno, ainda não indexado no projeto. */
  @Prop({ type: [Object], default: undefined })
  webContent?: Array<{ title: string; url: string; text: string; finalUrl?: string }>;
}

export const ProjectPlanReviewSchema = SchemaFactory.createForClass(ProjectPlanReview);
ProjectPlanReviewSchema.index({ projectId: 1, createdAt: -1 });
