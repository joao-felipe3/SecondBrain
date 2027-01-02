import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type {
  Bonds,
  DecisionId,
  EndingId,
  Mark,
  QuestKind,
  RegionId,
  RibbonId,
  RibbonState,
  StoryVersion,
} from '../adventure.types';
import type { Vigil } from '../rules/habits.util';
import type { Camp, DecisionResult } from '../rules/campaign.util';

export type AdventureStateDocument = HydratedDocument<AdventureState>;

export interface AdventureQuest {
  kind: QuestKind;
  taskId: string;
}

/** O acampamento aberto pelo último foco; `outcome` é o resultado da decisão, depois de respondida. */
export interface StoredCamp extends Camp {
  outcome: Omit<DecisionResult, 'state'> | null;
}

@Schema({ collection: 'adventure_states', timestamps: true, minimize: false })
export class AdventureState {
  @Prop({ type: String, required: true, default: DEFAULT_USER_ID, unique: true })
  userId!: string;

  /** ausente é a Floresta */
  @Prop({ type: String })
  region?: RegionId;

  @Prop({ type: Number, min: 0 })
  stock?: number;

  @Prop({ type: Number })
  enough?: number;

  @Prop({ type: Number })
  word?: number;

  @Prop({ type: Number })
  memory?: number;

  @Prop({ type: MongooseSchema.Types.Mixed })
  ribbons?: Partial<Record<RibbonId, RibbonState>>;

  @Prop({ type: MongooseSchema.Types.Mixed })
  answers?: Partial<Record<DecisionId, string | null>>;

  @Prop({ type: [String], default: undefined })
  seen?: string[];

  @Prop({ type: MongooseSchema.Types.Mixed })
  side?: { id: string; step: number } | null;

  /** ausente nas campanhas de antes da versão 2 do roteiro */
  @Prop({ type: Number })
  version?: StoryVersion;

  @Prop({ type: Number, default: 0 })
  focusDone!: number;

  @Prop({ type: Number, required: true, min: 0 })
  herbs!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  potions!: number;

  @Prop({ type: [String], default: [] })
  marks!: Mark[];

  @Prop({ type: MongooseSchema.Types.Mixed })
  bonds?: Bonds;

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

  @Prop({ type: String })
  outing?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed })
  places?: Record<string, number>;

  @Prop({ type: MongooseSchema.Types.Mixed })
  vigil?: Vigil;

  /** o dia em que a fala da constância já foi contada */
  @Prop({ type: String })
  vigilTold?: string;

  /** a tarefa de um foco interrompido que ainda não foi retomada */
  @Prop({ type: String })
  interruptedTask?: string | null;

  /** o fim do último foco, para reconhecer a volta depois de dias parado */
  @Prop({ type: Date })
  lastFocusAt?: Date;

  @Prop({ type: Number })
  returns?: number;

  /** quantas conversas com o personagem querido já foram ouvidas; recomeça junto com a campanha */
  @Prop({ type: Number })
  partnerTalks?: number;

  /** últimas sessões que já renderam: o mesmo foco não conta duas vezes */
  @Prop({ type: [String], default: [] })
  processedSessions!: string[];
}

export const AdventureStateSchema = SchemaFactory.createForClass(AdventureState);
