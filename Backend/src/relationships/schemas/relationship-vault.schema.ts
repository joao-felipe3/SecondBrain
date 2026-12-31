import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import type { WrappedDekEnvelope } from '../relationships.types';

/**
 * Cofre do Diário Trancado (Fase 20, itens 40, 41 e 45).
 * Guarda apenas os envelopes cifrados da DEK (nunca a senha nem o código de recuperação em texto plano).
 */
@Schema({ collection: 'relationship_vaults', timestamps: true })
export class RelationshipVault extends Document {
  @Prop({ required: true, unique: true, index: true })
  userId: string;

  @Prop({ type: Object, required: true })
  passphraseEnvelope: WrappedDekEnvelope;

  @Prop({ type: Object, required: true })
  recoveryEnvelope: WrappedDekEnvelope;

  /** Bloqueio automático por inatividade (padrão 10 minutos). */
  @Prop({ type: Number, min: 1, max: 120, default: 10 })
  autoLockMinutes: number;

  /** Modo Pausar: esconde a área na Casa do Herói e silencia avisos sem apagar nada (Item 45). */
  @Prop({ default: false })
  paused: boolean;

  /** O último dia em que o aviso discreto saiu no celular: o mesmo lembrete não se repete no dia seguinte. */
  @Prop({ type: String, default: null })
  lastNoticeDay: string | null;

  /** Aviso discreto no celular e no relógio ("você tem um lembrete", Item 41). Desligado, só dentro do app. */
  @Prop({ default: true })
  discreteNotifications: boolean;

  /** Mimo fora de data (Item 21): desligável, sem frequência fixa nem contador. */
  @Prop({ default: true })
  offDateTreatsEnabled: boolean;

  /** Pesquisa web com IA sob pedido (Itens 36–38): desligada, tudo funciona 100% local com as notas. */
  @Prop({ default: true })
  researchAiEnabled: boolean;

  /** Biometria opcional via WebAuthn (Item 40). */
  @Prop({ type: String, default: null })
  biometricCredentialId: string | null;

  @Prop({ type: String, default: null })
  biometricLabel: string | null;

  /** Chave pública SPKI (DER base64url) para verificação criptográfica FIDO2/WebAuthn (Item 40). */
  @Prop({ type: String, default: null })
  biometricPublicKeySpki: string | null;

  @Prop({ type: Number, default: 0 })
  biometricSignCount: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RelationshipVaultSchema = SchemaFactory.createForClass(RelationshipVault);
