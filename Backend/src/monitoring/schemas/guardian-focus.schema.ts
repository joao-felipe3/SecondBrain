import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const FOCUS_PHASES = ['focus', 'break'] as const;
export type FocusPhase = (typeof FOCUS_PHASES)[number];

/**
 * A sessão do cronômetro que está rodando agora (Fase 13, item 9). O cronômetro vive no navegador; isto é só o aviso
 * para o Guardião. Vale até `endsAt`, então fechar a aba no meio não deixa um bloqueio esquecido.
 */
@Schema({ collection: 'guardian_focus', timestamps: true })
export class GuardianFocus extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, enum: FOCUS_PHASES, required: true })
  phase!: FocusPhase;

  @Prop({ type: Date, required: true })
  endsAt!: Date;

  @Prop({ type: String, default: null, maxlength: 200 })
  taskName!: string | null;
}

export const GuardianFocusSchema = SchemaFactory.createForClass(GuardianFocus);
