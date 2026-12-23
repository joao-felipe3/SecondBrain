import type { ProgressSource } from './progress-sources';

export const LEARNING_TUNING = {
  /** Recusas seguidas que calam uma fonte numa tarefa. */
  muteAfter: 3,
  /** Quantas respostas recentes contam. */
  window: 10,
  /** Respostas para acreditar num hábito de ajuste. */
  minAnswers: 3,
  /** O começo aprendido não passa disto, para mais ou para menos. */
  maxShiftMinutes: 60,
  /** Ajuste menor que isto é só arredondamento. */
  minShiftMinutes: 5,
} as const;

/** Fontes que só estimam o começo: nelas, o ajuste da pessoa ensina. */
export const ESTIMATES_START: readonly ProgressSource[] = ['github', 'document'];

/** Calada quando as últimas respostas foram todas recusas. `answers` vem da mais nova para a mais velha. */
export const isMuted = (answers: readonly boolean[]): boolean =>
  answers.length >= LEARNING_TUNING.muteAfter &&
  answers.slice(0, LEARNING_TUNING.muteAfter).every((yes) => !yes);

/** O quanto acreditar na fonte nesta tarefa: 1 sem histórico, menos a cada recusa. */
export function trust(answers: readonly boolean[]): number {
  const yes = answers.filter(Boolean).length;
  return (yes + 3) / (answers.length + 3);
}

/** O ajuste de começo que a pessoa costuma fazer, em minutos; 0 sem hábito claro. */
export function learnedShift(shifts: readonly number[]): number {
  if (shifts.length < LEARNING_TUNING.minAnswers) return 0;
  const sorted = [...shifts].sort((a, b) => a - b);
  const median = Math.round(sorted[Math.floor(sorted.length / 2)]);
  if (Math.abs(median) < LEARNING_TUNING.minShiftMinutes) return 0;
  const max = LEARNING_TUNING.maxShiftMinutes;
  return Math.min(max, Math.max(-max, median));
}
