import { SchemaFactory, Prop, Schema } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProjectMaterialDocument = ProjectMaterial & Document;
export type ProjectMaterialChunkDocument = ProjectMaterialChunk & Document;
export type MaterialKind = 'aula' | 'prova' | 'outro';
export type MaterialStatus = 'indexado' | 'erro';

/** Material enviado pelo usuário. O arquivo bruto não é guardado: só o texto, em trechos (ProjectMaterialChunk). */
@Schema({ timestamps: true })
export class ProjectMaterial {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Project', index: true })
  projectId!: Types.ObjectId;

  @Prop({ required: true, maxlength: 200 })
  name!: string;

  @Prop({ required: true, enum: ['aula', 'prova', 'outro'], default: 'outro' })
  kind!: MaterialKind;

  @Prop({ required: true })
  mime!: string;

  @Prop({ required: true, min: 0 })
  sizeBytes!: number;

  @Prop({ required: true, enum: ['indexado', 'erro'] })
  status!: MaterialStatus;

  @Prop({ required: false })
  error?: string;

  @Prop({ default: 0 })
  pages!: number;

  @Prop({ default: 0 })
  chunks!: number;

  /** Tópicos cobrados (só provas), extraídos por IA uma vez e guardados para não gastar chamada de novo */
  @Prop({ type: [{ name: String, count: Number, _id: false }], default: undefined })
  topics?: { name: string; count?: number }[];
}

export const ProjectMaterialSchema = SchemaFactory.createForClass(ProjectMaterial);

@Schema({ timestamps: true, collection: 'project_material_chunks' })
export class ProjectMaterialChunk {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Project', index: true })
  projectId!: Types.ObjectId;

  @Prop({ required: true, type: Types.ObjectId, ref: 'ProjectMaterial', index: true })
  materialId!: Types.ObjectId;

  @Prop({ required: true })
  page!: number;

  @Prop({ required: true })
  text!: string;
}

export const ProjectMaterialChunkSchema = SchemaFactory.createForClass(ProjectMaterialChunk);
