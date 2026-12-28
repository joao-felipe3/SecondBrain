import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ProjectChatMessageDocument = HydratedDocument<ProjectChatMessage>;

/** Uma troca da conversa sobre o projeto: a pergunta, a resposta e de onde ela veio. */
@Schema({ timestamps: true, collection: 'project_chat_messages' })
export class ProjectChatMessage {
  @Prop({ type: Types.ObjectId, required: true })
  projectId!: Types.ObjectId;

  @Prop({ required: true })
  question!: string;

  @Prop({ required: true })
  answer!: string;

  /** a pergunta foi feita com busca na web */
  @Prop({ default: false })
  web!: boolean;

  @Prop({ type: [String], default: [] })
  basis!: string[];

  @Prop({ type: [{ _id: false, material: String, page: Number }], default: [] })
  sources!: { material: string; page: number }[];

  /** O que a pessoa já fez ou anotou e apoiou a resposta (Fase 16, item 11; Fase 17B, item 19). */
  @Prop({ type: [{ _id: false, kind: { type: String }, title: String, at: Date }], default: [] })
  memories!: { kind: 'task' | 'dump' | 'note'; title: string; at: Date }[];

  /** As tarefas e os projetos ligados que apoiaram a resposta (Fase 16, item 25). */
  @Prop({ type: [{ _id: false, kind: { type: String }, title: String, why: String }], default: [] })
  linked!: { kind: 'task' | 'project'; title: string; why: string }[];

  @Prop({ type: [{ _id: false, title: String, url: String }], default: [] })
  links!: { title: string; url: string }[];
}

export const ProjectChatMessageSchema = SchemaFactory.createForClass(ProjectChatMessage);
ProjectChatMessageSchema.index({ projectId: 1, createdAt: -1 });
