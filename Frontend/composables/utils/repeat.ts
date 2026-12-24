// Repetição comum de uma tarefa (não é hábito): todo ano, ou alguns dias depois de concluir.
import type { TaskRepeat } from '~/models/Task';

export type RepeatMode = TaskRepeat['mode'];

export const REPEAT_OPTIONS: Array<{ title: string; value: RepeatMode | null }> = [
  { title: 'Não repete', value: null },
  { title: 'Todo ano', value: 'yearly' },
  { title: 'Dias depois de concluir', value: 'after-done' },
];
export const REPEAT_MAX_DAYS = 3650;
export const REPEAT_DEFAULT_DAYS = 30;

const daysText = (repeat: TaskRepeat) => `${repeat.days} ${repeat.days === 1 ? 'dia' : 'dias'}`;

/** Para o cartão, onde cabe pouco: "↻ todo ano", "↻ 30 dias". */
export function shortRepeatLabel(repeat: TaskRepeat | null | undefined): string {
  if (!repeat) return '';
  return repeat.mode === 'yearly' ? '↻ todo ano' : `↻ ${daysText(repeat)}`;
}

export function repeatLabel(repeat: TaskRepeat | null | undefined): string {
  if (!repeat) return '';
  return repeat.mode === 'yearly' ? 'Volta todo ano' : `Volta ${daysText(repeat)} depois de concluir`;
}
