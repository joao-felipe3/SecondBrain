// Lembrete com data e hora de uma tarefa (Fase 17B, item 1), separado do prazo. O servidor avisa pelos aparelhos com Web
// Push; onde não há, quem avisa é o app aberto (`useReminders`). No hábito, a hora vem da regra dele (`HabitReminder`).
import { addDays, dayKey, type DayKey } from '~/composables/utils/dayKeys';
import { isTaskDone, taskDayKey } from '~/composables/utils/taskDates';
import { isPutAway } from '~/composables/utils/taskShelf';
import { shortDay } from '~/composables/utils/waiting';
import type { MaybeTask, TaskLike } from '~/models/Task';

export interface TaskReminder {
  at: string | Date;
  /** Quando o servidor tentou avisar. */
  firedAt?: string | Date;
  /** Chegou a algum aparelho. */
  sent?: boolean;
}

const MINUTE_MS = 60_000;
/** Até aqui, o aviso está na hora. */
const ON_TIME_MS = 5 * MINUTE_MS;
/** Depois disto, o aviso que já tocou em algum aparelho não se repete neste. */
const HEARD_MS = 10 * MINUTE_MS;

const pad = (n: number) => String(n).padStart(2, '0');
export const timeOf = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** "hoje às 14:00", "ontem às 14:00", "30/12 às 14:00" */
export function whenText(value: string | Date, now: Date = new Date()): string {
  const at = new Date(value);
  const [day, today] = [dayKey(at), dayKey(now)];
  const names: Record<DayKey, string> = {
    [today]: 'hoje',
    [addDays(today, -1)]: 'ontem',
    [addDays(today, 1)]: 'amanhã',
  };
  return `${names[day] ?? shortDay(day)} às ${timeOf(at)}`;
}

/** O mesmo título do aviso que o servidor manda. */
export function reminderTitle(value: string | Date, now: Date = new Date()): string {
  const at = new Date(value);
  if (now.getTime() - at.getTime() <= ON_TIME_MS) return `Lembrete · ${timeOf(at)}`;
  return `Lembrete atrasado · era ${whenText(at, now).replace('hoje ', '')}`;
}

/** A hora sugerida ao abrir o campo: 9h do dia do prazo ou, vencendo hoje ou sem prazo, daqui a pelo menos uma hora. */
export function suggestedReminder(task: Pick<TaskLike, 'deadline'>, now: Date = new Date()): Date {
  const day = taskDayKey(task);
  if (day && day > dayKey(now)) return new Date(`${day}T09:00:00`);
  const next = new Date(now.getTime() + 60 * MINUTE_MS);
  if (next.getMinutes() || next.getSeconds()) next.setHours(next.getHours() + 1);
  next.setMinutes(0, 0, 0);
  return next;
}

/** A hora do lembrete chegou, e a tarefa ainda está por fazer. */
export function reminderRang(task: MaybeTask, now: Date = new Date()): boolean {
  const at = task?.reminder?.at;
  return !!at && !isTaskDone(task) && !isPutAway(task) && new Date(at) <= now;
}

/** Os que este aparelho mostra agora. `pushHere`: ele recebe os avisos do servidor, e só cobre o que não saiu. */
export function remindersToShow<T extends TaskLike>(tasks: T[], now: Date, pushHere: boolean): T[] {
  return (tasks || []).filter((task) => {
    if (!task?._id || !reminderRang(task, now)) return false;
    const { firedAt, sent } = task.reminder as TaskReminder;
    if (firedAt && sent && now.getTime() - new Date(firedAt).getTime() > HEARD_MS) return false;
    return !pushHere || Boolean(firedAt && !sent);
  });
}
