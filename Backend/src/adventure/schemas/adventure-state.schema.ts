import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { DecisionId, EndingId, Mark, QuestKind } from '../adventure.types';
import type { Camp } from '../rules/campaign.util';

export type AdventureStateDocument = HydratedDocument<AdventureState>;

export interface AdventureQuest {
  kind: QuestKind;
  taskId: string;
}

/** O acampamento aberto pelo último foco; `outcome` é o resultado da decisão, depois de respondida. */
export interface StoredCamp extends Camp {
  outcome: { text: string; roll: number | null; success: boolean } | null;
}

@Schema({ collection: 'adventure_states', timestamps: true, minimize: false })
export class AdventureState {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, unique: true })
  userId!: string;

  @Prop({ type: Number, default: 0 })
  focusDone!: number;

  @Prop({ type: Number, required: true, min: 0 })
  herbs!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  potions!: number;

  @Prop({ type: [String], default: [] })
  marks!: Mark[];

  @Prop({ type: String, default: null })
  pendingDecision!: DecisionId | null;

  @Prop({ type: Boolean, default: false })
  lampLit!: boolean;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  quest!: AdventureQuest | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  camp!: StoredCamp | null;

  @Prop({ type: String, default: null })
  endingId!: EndingId | null;

  /** últimas sessões que já renderam: o mesmo foco não conta duas vezes */
  @Prop({ type: [String], default: [] })
  processedSessions!: string[];
}

export const AdventureStateSchema = SchemaFactory.createForClass(AdventureState);
