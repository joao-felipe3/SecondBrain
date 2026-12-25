import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** `capture`: só põe itens na Descarga. `claude`: consulta e cria pelo servidor MCP, sem apagar nada. */
export const OUTSIDE_KEY_KINDS = ['capture', 'claude'] as const;
export type OutsideKeyKind = (typeof OUTSIDE_KEY_KINDS)[number];

export type OutsideKeyDocument = HydratedDocument<OutsideKey>;

/** Uma chave de acesso de fora (ADR-040). Guarda só o hash; vale até ser cancelada ou a senha do dono mudar. */
@Schema({ collection: 'outside_keys', timestamps: true })
export class OutsideKey {
  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, enum: OUTSIDE_KEY_KINDS })
  kind!: OutsideKeyKind;

  @Prop({ type: String, required: true })
  name!: string;

  /** Só na do Claude: pode ler as notas que não são particulares. */
  @Prop({ type: Boolean, default: false })
  readNotes!: boolean;

  /** Criada sem a API pedir sessão: qualquer um na rede poderia tê-la criado, então deixa de valer quando ela pedir. */
  @Prop({ type: Boolean, default: false })
  madeWhileOpen!: boolean;

  @Prop({ type: Date })
  lastUsedAt?: Date;

  createdAt?: Date;
}

export const OutsideKeySchema = SchemaFactory.createForClass(OutsideKey);
