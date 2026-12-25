import { addDays, localDayKey } from '../gamification/rules/game-days.util';
import { isSeriesTemplate } from '../tasks/services/workflow/utils/habit-series.utils';
import { goalIsTight, isWeeklyGoal } from '../tasks/services/workflow/utils/weekly-goal.utils';
import type { TaskRecord } from '../tasks/domain/task.types';

const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;
/** Até aqui, o aviso está na hora. Depois, ele diz que atrasou. */
const ON_TIME_MS = 5 * MINUTE_MS;
const DEFAULT_HABIT_HOUR = 9;

/** "Lembrete · 14:00", ou de quando era, se chegou atrasado (o servidor estava desligado). */
export function reminderTitle(at: Date, now: Date, tzOffsetMinutes: number): string {
  const local = new Date(at.getTime() - tzOffsetMinutes * MINUTE_MS).toISOString();
  const time = local.slice(11, 16);
  if (now.getTime() - at.getTime() <= ON_TIME_MS) return `Lembrete · ${time}`;
  const [day, today] = [local.slice(0, 10), localDayKey(now, tzOffsetMinutes)];
  const when =
    day === today ? '' : day === addDays(today, -1) ? 'ontem ' : `${day.slice(8)}/${day.slice(5, 7)} `;
  return `Lembrete atrasado · era ${when}às ${time}`;
}

/**
 * A hora do lembrete próprio desta ocorrência, se ela já chegou e ainda não virou um aviso. A que passou há mais de um dia
 * não avisa mais: a vez dela já foi.
 */
export function dueHabitReminder(task: TaskRecord, now: Date, tzOffsetMinutes: number): Date | null {
  const own = task.habitReminder;
  if (!own?.enabled || !task.deadline || isSeriesTemplate(task)) return null;
  // na meta semanal, só quando não sobra mais dia livre, e aí em cada dia até o domingo
  const today = localDayKey(now, tzOffsetMinutes);
  const weekly = isWeeklyGoal(task.recurringRule);
  if (weekly && !goalIsTight(task, today)) return null;
  const day = weekly ? today : localDayKey(task.deadline, tzOffsetMinutes);
  const midnight = Date.parse(`${day}T00:00:00.000Z`);
  const minutes = (own.hour ?? DEFAULT_HABIT_HOUR) * 60 + (own.minute ?? 0) + tzOffsetMinutes;
  const at = new Date(midnight + minutes * MINUTE_MS);
  const late = now.getTime() - at.getTime();
  if (late < 0 || late > DAY_MS) return null;
  // já avisado nesta hora, ou adiado para depois dela
  return task.reminder && task.reminder.at >= at ? null : at;
}
