import { addDays, diffDays } from '../gamification/rules/game-days.util';
import { addMonths, toDateKey } from '../tasks/services/workflow/utils/recurring-dates.utils';

type Repeating = { dueOn: string; everyMonths: number | null; dayOfMonth: number };
type Noticeable = { dueOn: string; noticeDays: number; noticed: string | null };

const step = (from: string, months: number, day: number): string =>
  toDateKey(addMonths(new Date(`${from}T00:00:00.000Z`), months, day));

/**
 * O vencimento seguinte ao resolver hoje. Adiantado ou no dia, é o próximo da série; atrasado, pula os que já passaram,
 * porque a pessoa está dizendo que ficou em dia.
 */
export function nextDueOn(item: Repeating, today: string): string | null {
  if (!item.everyMonths) return null;
  for (let turn = 1; ; turn++) {
    // sempre a partir da data original: somar mês a mês perderia o dia 31
    const next = step(item.dueOn, turn * item.everyMonths, item.dayOfMonth);
    if (next > today) return next;
  }
}

/** O aviso que cabe hoje, ou `null`: um com a antecedência escolhida e outro no dia. */
export function noticeOf(item: Noticeable, today: string): string | null {
  if (today < addDays(item.dueOn, -item.noticeDays)) return null;
  const key = `${item.dueOn}:${today < item.dueOn ? 'ahead' : 'day'}`;
  return item.noticed === key ? null : key;
}

/** "hoje", "amanhã", "em 5 dias", "venceu ontem", "venceu há 3 dias". */
export function whenText(dueOn: string, today: string): string {
  const days = diffDays(today, dueOn);
  if (days === 0) return 'vence hoje';
  if (days === 1) return 'vence amanhã';
  if (days > 1) return `vence em ${days} dias`;
  return days === -1 ? 'venceu ontem' : `venceu há ${-days} dias`;
}
