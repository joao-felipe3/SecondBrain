// Conversa curta ao terminar uma tarefa (Fase 15B, Fatia 2). Regras puras; os textos ficam no Frontend.

/** Decidido com a pessoa: dobro ou mais, metade ou menos, ou 3 adiamentos; uma conversa por dia. */
export const DEBRIEF_TUNING = {
  over: 2,
  under: 0.5,
  postpones: 3,
  /** Diferença pequena em minutos não vale uma conversa, mesmo sendo o dobro. */
  minDifferenceMinutes: 15,
} as const;

/** Onde travou (item 14). */
export const BOTTLENECKS = [
  'unclear',
  'too-big',
  'missing-material',
  'fatigue',
  'interruptions',
  'avoidance',
] as const;
export type Bottleneck = (typeof BOTTLENECKS)[number];

/** Um jeito de fazer: vale como "o que funcionou" e como "o que mudar na próxima". */
export const WAYS = [
  'define-done',
  'split',
  'gather-first',
  'right-time',
  'take-breaks',
  'silence',
  // as três intervenções para ansiedade ou evitação (item 18)
  'tiny-step',
  'preview',
  'woop',
] as const;
export type Way = (typeof WAYS)[number];
export const AVOIDANCE_WAYS = ['tiny-step', 'preview', 'woop'] as const satisfies readonly Way[];

/** O que enganou a estimativa (item 20). `one-off` não vai se repetir, então não ensina nada às previsões. */
export const ESTIMATE_MISSES = [
  'harder',
  'unknown-steps',
  'scope-grew',
  'interrupted',
  'easier',
  'already-started',
  'one-off',
] as const;
export type EstimateMiss = (typeof ESTIMATE_MISSES)[number];

export const QUESTIONS = ['bottleneck', 'worked', 'estimate', 'fix'] as const;
export type Question = (typeof QUESTIONS)[number];

export interface Deviation {
  time: 'over' | 'under' | null;
  postponed: boolean;
}

export interface TaskFigures {
  minutes: number;
  plannedMinutes: number;
  postponeCount: number;
}

/** O desvio que merece conversa, ou `null`. Sem tempo registrado, só os adiamentos contam. */
export function deviationOf({ minutes, plannedMinutes, postponeCount }: TaskFigures): Deviation | null {
  const t = DEBRIEF_TUNING;
  let time: Deviation['time'] = null;
  if (minutes > 0 && plannedMinutes > 0) {
    const farApart = Math.abs(minutes - plannedMinutes) >= t.minDifferenceMinutes;
    if (farApart && minutes >= plannedMinutes * t.over) time = 'over';
    else if (farApart && minutes <= plannedMinutes * t.under) time = 'under';
  }
  const postponed = postponeCount >= t.postpones;
  return time || postponed ? { time, postponed } : null;
}

/** No máximo 3 perguntas, escolhidas pelo desvio. */
export function questionsFor({ time, postponed }: Deviation): Question[] {
  if (time === 'over') return ['bottleneck', 'estimate', 'fix'];
  if (postponed) return ['bottleneck', 'worked', 'fix'];
  return ['worked', 'estimate'];
}

/** Qual conversa importa mais: passar do tempo, depois adiar muito, depois sobrar tempo. */
export function weightOf(deviation: Deviation, figures: TaskFigures): number {
  const minutes = Math.abs(figures.minutes - figures.plannedMinutes);
  if (deviation.time === 'over') return 2_000_000 + minutes;
  if (deviation.postponed) return 1_000_000 + figures.postponeCount;
  return minutes;
}
