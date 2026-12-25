// Regra de repetição de um hábito na tela: textos curtos e as datas (data final e exceções) como "AAAA-MM-DD".
import type { RecurringRule } from '~/models/Task';
import { addDays, dayToDate, deadlineDay, type DayKey } from './dayKeys';

/** Segunda primeiro, como na semana da série; o valor é o do servidor (0 = domingo). */
export const HABIT_WEEKDAYS = [
  { value: 1, short: 'seg', name: 'segunda' },
  { value: 2, short: 'ter', name: 'terça' },
  { value: 3, short: 'qua', name: 'quarta' },
  { value: 4, short: 'qui', name: 'quinta' },
  { value: 5, short: 'sex', name: 'sexta' },
  { value: 6, short: 'sáb', name: 'sábado' },
  { value: 0, short: 'dom', name: 'domingo' },
] as const;

export const HABIT_FREQUENCIES = [
  { title: 'Diário', value: 'daily' },
  { title: 'Dias úteis (seg–sex)', value: 'weekdays' },
  { title: 'Semanal', value: 'weekly' },
  { title: 'Quinzenal', value: 'biweekly' },
  { title: 'Mensal', value: 'monthly' },
  { title: 'Vezes por semana', value: 'weekly-goal' },
];

/** Quantas vezes por semana a meta começa pedindo. */
export const DEFAULT_TIMES_PER_WEEK = 3;

const SHORT_LABEL: Record<string, string> = {
  daily: 'Diário',
  weekdays: 'Dias úteis',
  weekly: 'Semanal',
  biweekly: 'Quinzenal',
  monthly: 'Mensal',
};

type Rule = Partial<RecurringRule> | null | undefined;

const frequencyOf = (rule: Rule) => String(rule?.frequency || 'daily').toLowerCase();

/** "3 vezes por semana, em qualquer dia": os dias livres não são falha. */
export const isWeeklyGoal = (rule: Rule) => frequencyOf(rule) === 'weekly-goal';

export const timesPerWeek = (rule: Rule) => Number(rule?.timesPerWeek) || 1;

/** Semanal e quinzenal podem marcar dias; nas outras frequências eles não se aplicam. */
export const usesWeekdays = (rule: Rule) => ['weekly', 'biweekly'].includes(frequencyOf(rule));

/** O que o intervalo conta ("a cada 2 ___"); vazio quando a frequência não tem intervalo. */
export function intervalUnit(rule: Rule): string {
  const plural = (Number(rule?.interval) || 1) > 1;
  switch (frequencyOf(rule)) {
    case 'daily':
      return plural ? 'dias' : 'dia';
    case 'weekly':
      return plural ? 'semanas' : 'semana';
    case 'monthly':
      return plural ? 'meses' : 'mês';
    default:
      return '';
  }
}

/** Para o cartão: "Diário", "seg, qua, sex", "A cada 2 semanas". */
export function shortRuleLabel(rule: Rule): string {
  if (isWeeklyGoal(rule)) return `${timesPerWeek(rule)}x por semana`;
  const interval = Number(rule?.interval) || 1;
  const unit = intervalUnit(rule);
  const days = usesWeekdays(rule)
    ? HABIT_WEEKDAYS.filter((day) => rule?.daysOfWeek?.includes(day.value)).map((day) => day.short)
    : [];
  const base =
    interval > 1 && unit
      ? `A cada ${interval} ${unit}`
      : (SHORT_LABEL[frequencyOf(rule)] ?? 'Recorrente');
  if (!days.length) return base;
  return base === 'Semanal' ? days.join(', ') : `${base}: ${days.join(', ')}`;
}

/** Segunda-feira da semana de um dia. */
export const mondayOf = (day: DayKey): DayKey => addDays(day, -((dayToDate(day).getDay() + 6) % 7));

type GoalTask = {
  recurringRule?: Rule;
  recurringDate?: unknown;
  deadline?: unknown;
  goalLeft?: number;
};

/** Como vai a semana, no lugar do prazo: "Faltam 2 até domingo" ou, com a meta batida, "A partir de segunda". */
export function goalStatus(task: GoalTask, today: DayKey): string | null {
  const until = deadlineDay(task?.deadline);
  if (!isWeeklyGoal(task?.recurringRule) || !until || until < today) return null;
  const from = deadlineDay(task.recurringDate);
  if (from && mondayOf(from) > mondayOf(today)) {
    return mondayOf(from) === addDays(mondayOf(today), 7) && from === mondayOf(from)
      ? 'A partir de segunda'
      : `A partir de ${from.slice(8)}/${from.slice(5, 7)}`;
  }
  const left = Math.max(1, Number(task.goalLeft) || timesPerWeek(task.recurringRule));
  const end = dayToDate(until).getDay() === 0 ? 'domingo' : `${until.slice(8)}/${until.slice(5, 7)}`;
  return `${left === 1 ? 'Falta 1' : `Faltam ${left}`} até ${until === today ? 'hoje' : end}`;
}

/** A sequência conta vezes seguidas; só é em "dias" quando o hábito é diário, e em semanas na meta semanal. */
export const streakUnit = (rule: Rule) =>
  isWeeklyGoal(rule)
    ? ' sem'
    : frequencyOf(rule) === 'daily' && (Number(rule?.interval) || 1) === 1
      ? 'd'
      : 'x';

/** Data do servidor (meia-noite UTC) ou já em texto → "AAAA-MM-DD". */
export function ruleDay(value: unknown): string {
  const raw =
    value && typeof value === 'object' && !(value instanceof Date) && 'date' in value
      ? (value as { date: unknown }).date
      : value;
  if (!raw) return '';
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const date = new Date(raw as string);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export const dayLabel = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
