import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AuthSessionDocument = HydratedDocument<AuthSession>;

/** Uma entrada no app. Guarda o hash do token: quem ler o banco não consegue usar a sessão. */
@Schema({ collection: 'auth_sessions', timestamps: true })
export class AuthSession {
  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;
}

export const AuthSessionSchema = SchemaFactory.createForClass(AuthSession);
// o próprio MongoDB apaga a sessão vencida
AuthSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
