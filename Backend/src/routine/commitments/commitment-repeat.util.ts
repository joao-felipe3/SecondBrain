import { addDays, weekdayOf } from '../routine.util';

export const REPEAT_UNITS = ['day', 'week', 'month', 'month-weekday', 'year'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];

/** De quanto em quanto tempo o compromisso volta, contado do primeiro dia dele. */
export interface CommitmentRepeat {
  unit: RepeatUnit;
  /** A cada quantos dias, semanas, meses ou anos. */
  every: number;
  /**
   * O dia do mês que deu origem à série. Num mês mais curto ela cai no último dia, e sem isto uma série cortada em
   * fevereiro esqueceria o dia 31. Em `month-weekday`, diz qual das semanas: de 29 em diante é a última.
   */
  day: number;
  /** O último dia em que ainda pode acontecer; `null`: sem fim. */
  until: string | null;
}

export interface RepeatingDate {
  /** O primeiro dia. */
  date: string;
  repeat?: CommitmentRepeat | null;
  /** Dias em que a ocorrência não acontece. */
  exceptions?: string[] | null;
}

const DAY_MS = 86_400_000;
export const dayOfMonth = (key: string): number => Number(key.slice(8, 10));
const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);
const lastDayOfMonth = (key: string) =>
  new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate();

/** O compromisso acontece neste dia? */
export function happensOn({ date, repeat, exceptions }: RepeatingDate, day: string): boolean {
  if (!repeat) return day === date;
  if (day < date || (repeat.until && day > repeat.until) || exceptions?.includes(day)) return false;
  const { unit, every } = repeat;
  if (unit === 'day') return daysBetween(date, day) % every === 0;
  if (unit === 'week') return daysBetween(date, day) % (7 * every) === 0;

  const months = monthIndex(day) - monthIndex(date);
  if (months % (unit === 'year' ? 12 * every : every) !== 0) return false;
  const last = lastDayOfMonth(day);
  if (unit !== 'month-weekday') return dayOfMonth(day) === Math.min(repeat.day, last);

  if (weekdayOf(day) !== weekdayOf(date)) return false;
  const week = Math.ceil(repeat.day / 7);
  return week === 5 ? dayOfMonth(day) > last - 7 : Math.ceil(dayOfMonth(day) / 7) === week;
}

/** Até onde se procura a próxima ocorrência: dez anos. */
const NEAREST_DAYS = 3660;

/** A próxima ocorrência a partir de `today`; numa série que acabou, a última. Sem nenhuma, o primeiro dia. */
export function nearestDay(item: RepeatingDate, today: string): string {
  if (!item.repeat) return item.date;
  const { until } = item.repeat;
  const first = item.date > today ? item.date : today;
  const limit = addDays(first, NEAREST_DAYS);
  const end = until && until < limit ? until : limit;
  for (let day = first; day <= end; day = addDays(day, 1)) if (happensOn(item, day)) return day;
  const last = until && until < today ? until : addDays(today, -1);
  const floor = addDays(last, -NEAREST_DAYS);
  for (let day = last; day >= item.date && day >= floor; day = addDays(day, -1))
    if (happensOn(item, day)) return day;
  return item.date;
}

/** Os dias em que acontece entre `from` e `to`, incluídos. */
export function daysOf(item: RepeatingDate, from: string, to: string): string[] {
  if (!item.repeat) return item.date >= from && item.date <= to ? [item.date] : [];
  const end = item.repeat.until && item.repeat.until < to ? item.repeat.until : to;
  const days: string[] = [];
  for (let day = item.date > from ? item.date : from; day <= end; day = addDays(day, 1)) {
    if (happensOn(item, day)) days.push(day);
  }
  return days;
}
