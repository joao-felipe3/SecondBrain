import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type OwnerCredentialDocument = HydratedDocument<OwnerCredential>;

/** A senha do dono, só como hash. Criada por `npm run auth:password`, nunca pela API. */
@Schema({ collection: 'owner_credentials', timestamps: true })
export class OwnerCredential {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, required: true })
  passwordHash!: string;
}

export const OwnerCredentialSchema = SchemaFactory.createForClass(OwnerCredential);
