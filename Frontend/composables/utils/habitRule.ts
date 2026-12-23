// Regra de repetição de um hábito na tela: textos curtos e as datas (data final e exceções) como "AAAA-MM-DD".
import type { RecurringRule } from '~/models/Task';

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
];

const SHORT_LABEL: Record<string, string> = {
  daily: 'Diário',
  weekdays: 'Dias úteis',
  weekly: 'Semanal',
  biweekly: 'Quinzenal',
  monthly: 'Mensal',
};

type Rule = Partial<RecurringRule> | null | undefined;

const frequencyOf = (rule: Rule) => String(rule?.frequency || 'daily').toLowerCase();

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

/** A sequência conta vezes seguidas; só é em "dias" quando o hábito é diário. */
export const streakUnit = (rule: Rule) =>
  frequencyOf(rule) === 'daily' && (Number(rule?.interval) || 1) === 1 ? 'd' : 'x';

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
