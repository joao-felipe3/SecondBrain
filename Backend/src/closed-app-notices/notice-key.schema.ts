import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export const NOTICE_SUBJECTS = ['task', 'intervention', 'anchor'] as const;
export type NoticeSubject = (typeof NOTICE_SUBJECTS)[number];

/**
 * A chave dos botões de um aviso (Fase 17, item 31). Como a do lembrete: vale para um assunto e uma vez, no lugar da
 * sessão, que o service worker não tem garantida. Guarda-se o resumo dela, nunca a chave.
 */
@Schema({ collection: 'notice_keys' })
export class NoticeKey {
  @Prop({ required: true, unique: true })
  hash!: string;

  @Prop({ required: true })
  userId!: string;

  @Prop({ type: String, required: true, enum: NOTICE_SUBJECTS })
  subject!: NoticeSubject;

  /** A tarefa, o aviso da Vigília ou o bloco da rotina. */
  @Prop({ required: true })
  refId!: string;

  /** O dia da âncora. */
  @Prop({ type: String, default: null })
  day!: string | null;

  @Prop({ required: true })
  expireAt!: Date;
}

export const NoticeKeySchema = SchemaFactory.createForClass(NoticeKey);
NoticeKeySchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
