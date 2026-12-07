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

  @Prop({ required: true, default: '' })
  summary!: string;

  @Prop({ type: [Object], default: [] })
  diffs!: PlanDiff[];
}

export const ProjectPlanReviewSchema = SchemaFactory.createForClass(ProjectPlanReview);
ProjectPlanReviewSchema.index({ projectId: 1, createdAt: -1 });
