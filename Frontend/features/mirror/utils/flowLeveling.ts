// Textos e tipos do nivelamento dinâmico de Flow (Fase 16, itens 18 e 21), sem Vue.

export type FlowVerdict = 'easy' | 'right' | 'hard';
export type FlowZone = 'learning' | 'bored' | 'flow' | 'anxious';
export type FlowSignalSource = 'feedback' | 'rpe' | 'friction';

export interface FlowAuditSignal {
  source: FlowSignalSource;
  effect: 'easier' | 'harder' | 'balanced';
  label: string;
}

export interface RecentFlowFeedback {
  taskId: string;
  taskName: string | null;
  verdict: FlowVerdict;
  difficulty: number | null;
  day: string;
}

export interface FlowLevelingView {
  version: number;
  enabled: boolean;
  zone: FlowZone;
  score: number;
  signalCount: number;
  minSignals: number;
  dailyGoalFactor: number;
  recommendedDifficulty: { min: number; max: number };
  summary: string;
  advice: string;
  whyDetail: string;
  signals: FlowAuditSignal[];
  counts: {
    easy: number;
    right: number;
    hard: number;
    totalFeedback: number;
    rpeSamples: number;
    frictionSamples: number;
  };
  difficultyNote: string | null;
  recentFeedback: RecentFlowFeedback[];
}

export const FLOW_VERDICT_OPTIONS: ReadonlyArray<{ value: FlowVerdict; label: string }> = [
  { value: 'easy', label: 'Foi fácil' },
  { value: 'right', label: 'Na medida' },
  { value: 'hard', label: 'Foi difícil' },
];

export const FLOW_VERDICT_LABEL: Record<FlowVerdict, string> = {
  easy: 'Foi fácil',
  right: 'Na medida',
  hard: 'Foi difícil',
};

export const FLOW_ZONE_TITLE: Record<FlowZone, string> = {
  learning: 'Ainda calibrando',
  bored: 'Fácil demais',
  flow: 'Na zona de Flow',
  anxious: 'Puxado demais',
};

export function difficultyBandText(band: { min: number; max: number }): string {
  return band.min === band.max ? `Nv. ${band.min}` : `Nv. ${band.min} a ${band.max}`;
}

export function dailyGoalText(factor: number): string {
  if (factor > 1) return `+${Math.round((factor - 1) * 100)}%`;
  if (factor < 1) return `${Math.round((factor - 1) * 100)}%`;
  return 'Normal';
}
