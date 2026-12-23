import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../../shared/live/change-feed';
import { PROGRESS_SOURCES, type ProgressSource } from '../rules/progress-sources';
import {
  SUGGESTION_KINDS,
  SUGGESTION_STATUSES,
  SUGGESTION_TUNING,
  type SuggestionKind,
  type SuggestionStatus,
} from '../rules/suggestion.util';

/** Progresso deduzido de uma evidência (ADR-024). Nada muda na tarefa antes de a pessoa aceitar. */
@Schema({ collection: 'progress_suggestions', timestamps: true })
export class ProgressSuggestion extends Document {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, enum: SUGGESTION_KINDS, required: true })
  kind!: SuggestionKind;

  @Prop({ type: String, enum: PROGRESS_SOURCES, required: true })
  source!: ProgressSource;

  /** Identifica a evidência: a mesma chave nunca gera duas sugestões. */
  @Prop({ type: String, required: true, maxlength: 300 })
  evidenceKey!: string;

  @Prop({ type: String, required: true })
  taskId!: string;

  /** Dia local da evidência (AAAA-MM-DD). */
  @Prop({ type: String, required: true })
  dayKey!: string;

  /** Só em `session`. */
  @Prop({ type: Date, default: null })
  startedAt!: Date | null;

  @Prop({ type: Date, default: null })
  endedAt!: Date | null;

  /** Só em `step`: o texto do passo da checklist. */
  @Prop({ type: String, default: null })
  step!: string | null;

  @Prop({ type: Number, required: true, min: 0, max: 1 })
  confidence!: number;

  @Prop({ type: String, required: true, maxlength: SUGGESTION_TUNING.maxReason })
  reason!: string;

  @Prop({ type: String, enum: SUGGESTION_STATUSES, default: 'pending' })
  status!: SuggestionStatus;

  @Prop({ type: Date, default: null })
  answeredAt!: Date | null;

  /** O que foi proposto, quando a pessoa ajustou antes de aceitar (item 9 aprende com isto). */
  @Prop({ type: Object, default: null })
  proposed!: { taskId: string; startedAt: Date; endedAt: Date } | null;

  /** Só quando o começo é estimado: desde quando há evidência de fato (o primeiro commit). */
  @Prop({ type: Date, default: null })
  observedFrom!: Date | null;

  /** Quanto o começo foi movido pelo que a pessoa costuma ajustar (item 9). */
  @Prop({ type: Number, default: 0 })
  shiftMinutes!: number;

  /** Respondida junto com esta outra, que viu o mesmo trabalho (item 6). */
  @Prop({ type: String, default: null })
  fusedInto!: string | null;

  /** Registrada por uma regra que a pessoa ligou. */
  @Prop({ type: Boolean, default: false })
  auto!: boolean;

  /** O que o aceite gravou, para poder desfazer. */
  @Prop({ type: Object, default: null })
  applied!: { sessionIds: string[]; pomodoros: number; minutes: number } | null;

  /** A pessoa pediu para voltar a sugerir: esta recusa não conta mais. */
  @Prop({ type: Boolean, default: false })
  forgotten!: boolean;

  createdAt?: Date;
}

export const ProgressSuggestionSchema = SchemaFactory.createForClass(ProgressSuggestion);
ProgressSuggestionSchema.index({ userId: 1, evidenceKey: 1 }, { unique: true });
ProgressSuggestionSchema.index({ userId: 1, status: 1, dayKey: 1 });
ProgressSuggestionSchema.index({ userId: 1, taskId: 1, source: 1, answeredAt: -1 });
ProgressSuggestionSchema.plugin(trackChanges('progress'));
