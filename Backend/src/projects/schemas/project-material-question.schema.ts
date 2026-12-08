import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ProjectMaterialQuestionDocument = HydratedDocument<ProjectMaterialQuestion>;

/** Uma pergunta feita aos materiais do projeto, com a resposta e os trechos em que ela se apoiou. */
@Schema({ timestamps: true, collection: 'project_material_questions' })
export class ProjectMaterialQuestion {
  @Prop({ type: Types.ObjectId, required: true })
  projectId!: Types.ObjectId;

  @Prop({ required: true })
  question!: string;

  @Prop({ required: true })
  answer!: string;

  @Prop({ type: [{ _id: false, material: String, page: Number }], default: [] })
  sources!: { material: string; page: number }[];
}

export const ProjectMaterialQuestionSchema = SchemaFactory.createForClass(ProjectMaterialQuestion);
ProjectMaterialQuestionSchema.index({ projectId: 1, createdAt: -1 });
