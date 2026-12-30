import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * A chave dos botões "Concluir" e "Adiar" de um aviso (Fase 17B, item 1). O service worker não tem a sessão garantida, e
 * a chave só serve para aquela tarefa, aquele aviso e uma vez. Guarda-se o resumo dela, nunca a chave.
 */
@Schema({ collection: 'reminder_keys' })
export class ReminderKey {
  @Prop({ required: true, unique: true })
  hash!: string;

  @Prop({ required: true })
  taskId!: string;

  /** O aviso de que ela veio: remarcado, a chave antiga não vale mais. */
  @Prop({ required: true })
  at!: Date;

  @Prop({ required: true })
  expireAt!: Date;

  /** `effort` responde só a nota de esforço, depois de concluir pelo aviso; sem isto, concluir e adiar. */
  @Prop()
  use?: string;
}

export const ReminderKeySchema = SchemaFactory.createForClass(ReminderKey);
ReminderKeySchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
