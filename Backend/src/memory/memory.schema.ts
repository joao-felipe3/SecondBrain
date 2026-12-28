import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { MEMORY_KINDS, type MemoryKind } from './memory.rules';

/** Um texto que a memória pode achar. Dá para refazer tudo a partir das tarefas, da Descarga e das notas. */
@Schema({ collection: 'memory_items', timestamps: true })
export class MemoryItem {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, enum: MEMORY_KINDS, required: true })
  kind!: MemoryKind;

  @Prop({ type: String, required: true })
  sourceId!: string;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, default: '' })
  text!: string;

  @Prop({ type: String, default: null })
  projectId!: string | null;

  /** Quando a tarefa foi concluída, ou o pensamento anotado. */
  @Prop({ type: Date, required: true })
  at!: Date;

  @Prop({ type: String, required: true })
  hash!: string;

  /** Números de 32 bits em sequência; vazio enquanto não foi preparado. */
  @Prop({ type: Buffer, default: null })
  vector!: Buffer | null;

  /** Com qual `MEMORY_VERSION` o vetor foi feito. */
  @Prop({ type: String, default: null })
  version!: string | null;

  /** A última tentativa que falhou: um texto com problema não trava os outros. */
  @Prop({ type: Date, default: null })
  failedAt!: Date | null;
}

export const MemoryItemSchema = SchemaFactory.createForClass(MemoryItem);
MemoryItemSchema.index({ userId: 1, kind: 1, sourceId: 1 }, { unique: true });
MemoryItemSchema.index({ userId: 1, version: 1 });

/** Se a pessoa ligou a memória. Sem registro, ela está desligada. */
@Schema({ collection: 'memory_state', timestamps: true })
export class MemoryState {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: Boolean, default: false })
  enabled!: boolean;

  /** Apagada e ainda não ligada de novo. */
  @Prop({ type: Date, default: null })
  erasedAt!: Date | null;
}

export const MemoryStateSchema = SchemaFactory.createForClass(MemoryState);
