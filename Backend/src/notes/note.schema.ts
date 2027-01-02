import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { trackChanges } from '../shared/live/change-feed';

export const NOTE_LIMITS = { title: 200, body: 50_000, tags: 10, tag: 30, links: 20 } as const;
export const NOTE_LINK_KINDS = ['project', 'task', 'note', 'track', 'module'] as const;

/** Para onde a nota aponta (Fase 17B, item 16; trilha e módulo, Fase 18, item 16). A área fica em `areaId`, porque é uma só. */
export interface NoteLink {
  kind: (typeof NOTE_LINK_KINDS)[number];
  id: string;
}
/** Por quanto tempo a nota apagada ainda pode voltar. */
export const NOTE_TRASH_DAYS = 30;

/**
 * Nota livre (Fase 17B, item 6, ADR-039). O texto é guardado como a pessoa escreveu, com marcas simples (`- [ ]`, `**`):
 * nunca vira HTML. Só entra na memória da conversa se a pessoa ligar a memória e a nota não for particular.
 */
@Schema({ collection: 'notes', versionKey: false })
export class Note {
  /** Criado pelo aparelho que escreveu: a nota feita sem internet já nasce com o id definitivo. */
  @Prop({ type: String, required: true })
  _id!: string;

  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, default: '', maxlength: NOTE_LIMITS.title })
  title!: string;

  @Prop({ type: String, default: '', maxlength: NOTE_LIMITS.body })
  body!: string;

  /** Particular: fica fora da IA também quando as outras puderem entrar. */
  @Prop({ type: Boolean, default: false })
  isPrivate!: boolean;

  @Prop({ type: String, default: null })
  areaId!: string | null;

  @Prop({ type: [{ _id: false, kind: String, id: String }], default: [] })
  links!: NoteLink[];

  /** O primeiro projeto de `links`, para a memória da conversa. As notas de antes das ligações só têm este campo. */
  @Prop({ type: String, default: null })
  projectId!: string | null;

  /** Etiquetas e nota fixada no alto da lista (Fase 17B, item 17). */
  @Prop({ type: [String], default: [] })
  tags!: string[];

  @Prop({ type: Boolean, default: false })
  pinned!: boolean;

  /** Sobe a cada gravação. É por ela que se percebe a mudança feita em outro aparelho. */
  @Prop({ type: Number, default: 1 })
  version!: number;

  /** A aba que gravou por último. */
  @Prop({ type: String, default: null })
  editor!: string | null;

  /** Quando a pessoa escreveu, que pode ser antes de o servidor receber. */
  @Prop({ type: Date, required: true })
  createdAt!: Date;

  @Prop({ type: Date, required: true })
  updatedAt!: Date;

  /** Na lixeira desde então. O Mongo apaga sozinho quando o prazo passa. */
  @Prop({ type: Date, default: null })
  deletedAt!: Date | null;
}

export const NoteSchema = SchemaFactory.createForClass(Note);
NoteSchema.index({ userId: 1, deletedAt: 1, updatedAt: -1 });
NoteSchema.index({ deletedAt: 1 }, { expireAfterSeconds: NOTE_TRASH_DAYS * 24 * 60 * 60 });
NoteSchema.plugin(trackChanges('notes'));
