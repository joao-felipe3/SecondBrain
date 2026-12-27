// "Aguardando" (Fase 17B, item 24): a tarefa que depende de alguém ou de algo. Enquanto espera ela não vence, não pune e
// não entra no plano, mas continua no mural, com o dia de cobrar.
import { addDays, type DayKey } from '~/composables/utils/dayKeys';
import { isPutAway } from '~/composables/utils/taskShelf';

export interface TaskWaiting {
  for: string;
  since: DayKey;
  followUpOn?: DayKey;
}
type MaybeWaiting = {
  shelf?: string | null;
  isConcluded?: boolean;
  waiting?: TaskWaiting | null;
};

export const isWaiting = (task: MaybeWaiting | null | undefined): boolean =>
  task?.shelf === 'waiting' && task.isConcluded !== true;

/** Não é para fazer agora: fora das listas de "o que fazer", mesmo quando continua no mural. */
export const isOutOfPlay = (task: MaybeWaiting | null | undefined): boolean =>
  isPutAway(task) || isWaiting(task);

/** "30/12" */
export const shortDay = (day: DayKey) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** "hoje", "ontem", "amanhã" ou "30/12" */
export function dayName(day: DayKey, today: DayKey): string {
  if (day === today) return 'hoje';
  if (day === addDays(today, -1)) return 'ontem';
  return day === addDays(today, 1) ? 'amanhã' : shortDay(day);
}

export const waitingText = (task: MaybeWaiting): string => `Aguardando ${task.waiting?.for ?? 'alguém'}`;

/** "Cobrar hoje", "Cobrar amanhã", "Cobrar 30/12"; vazio sem dia marcado. */
export function followUpText(task: MaybeWaiting, today: DayKey): string {
  const day = task.waiting?.followUpOn;
  if (!day) return '';
  if (day === today) return 'Cobrar hoje';
  if (day === addDays(today, 1)) return 'Cobrar amanhã';
  return `Cobrar ${day < today ? 'desde ' : ''}${shortDay(day)}`;
}

/** Já é dia de cobrar. */
export const followUpDue = (task: MaybeWaiting, today: DayKey): boolean =>
  isWaiting(task) && !!task.waiting?.followUpOn && task.waiting.followUpOn <= today;
