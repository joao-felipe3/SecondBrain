import { SchemaFactory, Prop, Schema } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ProjectResultDocument = ProjectResult & Document;
export type ResultKind = 'simulado' | 'prova' | 'exercicio' | 'outro';

/** Um resultado que o usuário informa (nota de simulado, prova, lista de exercícios) para a revisão do plano. */
@Schema({ timestamps: true })
export class ProjectResult {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Project', index: true })
  projectId!: Types.ObjectId;

  @Prop({ required: true, type: Date })
  date!: Date;

  @Prop({ required: true, enum: ['simulado', 'prova', 'exercicio', 'outro'], default: 'simulado' })
  kind!: ResultKind;

  @Prop({ required: true, maxlength: 120 })
  title!: string;

  /** Aproveitamento geral, de 0 a 100 */
  @Prop({ required: true, min: 0, max: 100 })
  scorePct!: number;

  /** Aproveitamento por tópico, quando o usuário sabe onde errou */
  @Prop({
    type: [
      {
        name: { type: String, maxlength: 120 },
        scorePct: { type: Number, min: 0, max: 100 },
        _id: false,
      },
    ],
    default: [],
  })
  topics!: { name: string; scorePct: number }[];

  @Prop({ required: false, maxlength: 500 })
  note?: string;
}

export const ProjectResultSchema = SchemaFactory.createForClass(ProjectResult);
ProjectResultSchema.index({ projectId: 1, date: -1 });
