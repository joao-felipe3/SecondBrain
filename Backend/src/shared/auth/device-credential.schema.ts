import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DeviceCredentialDocument = HydratedDocument<DeviceCredential>;

/** O acesso de um computador com o Guardião. Guarda só o hash; vale até ser cancelado ou a senha do dono mudar. */
@Schema({ collection: 'device_credentials', timestamps: true })
export class DeviceCredential {
  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true })
  name!: string;

  @Prop({ type: Date })
  lastUsedAt?: Date;

  createdAt?: Date;
}

export const DeviceCredentialSchema = SchemaFactory.createForClass(DeviceCredential);
