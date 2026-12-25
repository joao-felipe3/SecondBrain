import { addDays } from '../../gamification/rules/game-days.util';

// Resumo do mês (Fase 17B, item 26): regras puras. `month` é sempre AAAA-MM.

export const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Nos primeiros dias, o mês que interessa é o que acabou de terminar. */
export const OPENS_ON_LAST_MONTH_UNTIL = 7;

export const monthOf = (day: string): string => day.slice(0, 7);
export const firstDayOf = (month: string): string => `${month}-01`;
export const monthBefore = (month: string): string => monthOf(addDays(firstDayOf(month), -1));
export const lastDayOf = (month: string): string =>
  addDays(firstDayOf(monthOf(addDays(firstDayOf(month), 31))), -1);

export const defaultMonth = (today: string): string =>
  Number(today.slice(8)) <= OPENS_ON_LAST_MONTH_UNTIL ? monthBefore(monthOf(today)) : monthOf(today);

export interface MonthSpan {
  month: string;
  from: string;
  /** Hoje, no mês em andamento. */
  to: string;
}

/**
 * Os dias do mês e os do mês anterior com que comparar. O mês em andamento se compara com o mesmo trecho do anterior:
 * dezembro até o dia 10 contra novembro inteiro pareceria sempre um mês fraco.
 */
export function monthSpans(month: string, today: string): { now: MonthSpan; before: MonthSpan } {
  const previous = monthBefore(month);
  const end = lastDayOf(month);
  const running = today < end;
  const to = running ? today : end;
  const sameDay = `${previous}-${to.slice(8)}`;
  const previousEnd = lastDayOf(previous);
  return {
    now: { month, from: firstDayOf(month), to },
    before: {
      month: previous,
      from: firstDayOf(previous),
      to: running && sameDay < previousEnd ? sameDay : previousEnd,
    },
  };
}
