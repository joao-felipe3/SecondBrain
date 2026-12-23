import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { trackChanges } from '../shared/live/change-feed';

export const SESSION_KINDS = ['focus', 'short-break', 'long-break', 'sprint', 'maker'] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

/**
 * Tempo sem cronômetro que a pessoa confirmou (Fase 15A). Fica fora de `SESSION_KINDS` de propósito: quem mede foco
 * de verdade (portão do chefe, Sanidade, trabalho profundo) não o conta; quem mede tempo gasto o inclui.
 */
export const TRACKED_KIND = 'tracked';
export type StoredSessionKind = SessionKind | typeof TRACKED_KIND;

/** Sessão curta não pede nota: seria mais uma tarefa (Fase 15B, item 25). */
export const RATABLE_SECONDS = 25 * 60;
export const isRatable = (session: { kind: string; actualSeconds: number }): boolean =>
  !session.kind.endsWith('break') && session.actualSeconds >= RATABLE_SECONDS;

/** Durações aceitas de Bloco Maker em minutos (Fase 9, item 12). */
export const MAKER_DURATIONS_MIN = [60, 90, 120] as const;
export type MakerDurationMin = (typeof MAKER_DURATIONS_MIN)[number];

/** Motivos de interrupção durante um Bloco Maker. */
export const INTERRUPTION_REASONS = ['person', 'notification', 'urgency', 'physical', 'other'] as const;
export type InterruptionReason = (typeof INTERRUPTION_REASONS)[number];

/**
 * Origem do registro de interrupção.
 * `'os-guardian'` é o ponto de integração pronto para o Guardião do OS da Fase 13.
 */
export const INTERRUPTION_SOURCES = ['manual', 'os-guardian'] as const;
export type InterruptionSource = (typeof INTERRUPTION_SOURCES)[number];

export interface MakerDebrief {
  progress?: string;
  nextStep?: string;
  blocker?: string;
  intrusions?: string[];
}

export interface MakerInterruption {
  at: Date;
  reason: InterruptionReason;
  note?: string;
  source: InterruptionSource;
}

/** Por que a pessoa trocou de tarefa no meio de uma sessão (item 19). */
export const SWITCH_REASONS = [
  'real-urgency',
  'blocked',
  'energy-dropped',
  'external-interruption',
] as const;
export type SwitchReason = (typeof SWITCH_REASONS)[number];

@Schema({ collection: 'pomodoro_sessions', timestamps: true })
export class PomodoroSession extends Document {
  @Prop({ required: true })
  userId: string;

  /** Tarefa em foco (vazio nas pausas). */
  @Prop({ type: String, default: null })
  taskId: string | null;

  @Prop({ type: String, required: true, enum: [...SESSION_KINDS, TRACKED_KIND] })
  kind: StoredSessionKind;

  @Prop({ required: true })
  plannedSeconds: number;

  @Prop({ required: true })
  actualSeconds: number;

  /** Chegou ao fim do tempo previsto (não foi interrompida nem pulada). */
  @Prop({ required: true })
  completed: boolean;

  @Prop({ type: String, enum: [...SWITCH_REASONS, null], default: null })
  switchReason: SwitchReason | null;

  /** Intenção do aquecimento de 60 s (só Bloco Maker). */
  @Prop({ type: String, default: null })
  intention: string | null;

  /** "Primeiro toque" definido no aquecimento (só Bloco Maker). */
  @Prop({ type: String, default: null })
  firstTouch: string | null;

  /** O que a pessoa anotou ao terminar: no Bloco Maker e na Execução Guiada (progresso, próximo passo, impedimento). */
  @Prop({ type: Object, default: null })
  debrief: MakerDebrief | null;

  /** Interrupções registradas no Bloco Maker (manuais ou pelo Guardião do OS na Fase 13). */
  @Prop({
    type: [
      {
        at: { type: Date, required: true },
        reason: { type: String, enum: INTERRUPTION_REASONS, required: true },
        note: { type: String },
        source: { type: String, enum: INTERRUPTION_SOURCES, default: 'manual' },
      },
    ],
    default: [],
  })
  interruptions: MakerInterruption[];

  /** Nota de 1 a 5 que a pessoa deu à sessão; opcional. */
  @Prop({ type: Number, default: null, min: 1, max: 5 })
  quality: number | null;

  @Prop({ required: true })
  startedAt: Date;

  @Prop({ required: true })
  endedAt: Date;

  createdAt?: Date;
}

export const PomodoroSessionSchema = SchemaFactory.createForClass(PomodoroSession);
PomodoroSessionSchema.index({ userId: 1, startedAt: -1 });
PomodoroSessionSchema.index({ userId: 1, taskId: 1, startedAt: -1 });

// avisa as visões ao vivo e o cache das leituras a cada gravação (Fase 7, Onda C)
PomodoroSessionSchema.plugin(trackChanges('pomodoro'));
