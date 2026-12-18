import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';

/**
 * O áudio do canto do Bardo (MP3 de 30 s, ~750 KB), separado da crônica: a lista do Diário não carrega o som.
 * A letra com os tempos fica na própria crônica (`metadata.song`).
 */
@Schema({ collection: 'bard_songs', timestamps: true })
export class BardSong extends Document {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, index: true })
  userId!: string;

  /** a crônica `bard-weekly` que este canto acompanha */
  @Prop({ type: String, required: true, unique: true })
  entryId!: string;

  @Prop({ type: Buffer, required: true })
  audio!: Buffer;

  @Prop({ type: String, required: true })
  mime!: string;

  @Prop({ type: String, required: true })
  aiModel!: string;
}

export const BardSongSchema = SchemaFactory.createForClass(BardSong);
