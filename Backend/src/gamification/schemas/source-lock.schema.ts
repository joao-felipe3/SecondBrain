import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { LOCK_TUNING } from '../rules/source-lock.util';

/** Por que as fontes abriram antes do fim do dia. */
export const LOCK_RELEASE_KINDS = ['emergency', 'wellbeing'] as const;
export type LockReleaseKind = (typeof LOCK_RELEASE_KINDS)[number];

export interface LockRelease {
  day: string;
  at: Date;
  kind: LockReleaseKind;
  reason: string;
}

/** Mudança que afrouxa a trava: só vale no dia seguinte (RF9). */
export interface PendingLockChange {
  fromDay: string;
  enabled?: false;
  includeOffDays?: false;
  dailyLimitMinutes?: number;
}

/** Trava das fontes de uma pessoa (extensão da Fase 6). Desligada até ela ligar, e com prazo. */
@Schema({ collection: 'source_locks', timestamps: true })
export class SourceLock extends Document {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: Boolean, default: false })
  enabled!: boolean;

  /** Quando ela desliga sozinha, se ninguém renovar. */
  @Prop({ type: Date, default: null })
  expiresAt!: Date | null;

  @Prop({ type: Boolean, default: false })
  includeOffDays!: boolean;

  /** Soma dos passes pagos que podem começar no mesmo dia. */
  @Prop({ type: Number, default: LOCK_TUNING.dailyLimitMinutes })
  dailyLimitMinutes!: number;

  @Prop({ type: Object, default: null })
  pending!: PendingLockChange | null;

  @Prop({ type: [{ day: String, at: Date, kind: String, reason: String }], default: [], _id: false })
  releases!: LockRelease[];
}

export const SourceLockSchema = SchemaFactory.createForClass(SourceLock);
SourceLockSchema.plugin(trackChanges('monitoring'));
