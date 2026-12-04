// Regras do HP (item 4): perda leve, só depois do período de graça, e nunca mais de uma perda por dia. O cálculo é feito
// sob demanda (ao ler o snapshot), dia a dia, para os dias já fechados que ainda não foram acertados — sem cron.
import { addDays, diffDays } from './game-days.util';

/** No máximo quantos dias para trás um acerto olha (depois de uma ausência longa o HP já está no piso). */
export const MAX_SETTLE_DAYS = 14;

/** Período de graça em dias inteiros (48 h = 2 dias). */
export const graceDays = (graceHours: number): number =>
  Math.max(0, Math.ceil((Number(graceHours) || 0) / 24));

/** Dias fechados (até ontem) ainda não acertados, do mais antigo ao mais novo, no máximo `MAX_SETTLE_DAYS`. */
export function daysToSettle(settledThrough: string, today: string): string[] {
  const yesterday = addDays(today, -1);
  const total = diffDays(settledThrough, yesterday);
  if (total <= 0) return [];
  const count = Math.min(total, MAX_SETTLE_DAYS);
  return Array.from({ length: count }, (_, i) => addDays(yesterday, i - count + 1));
}

/** O que a regra sabe sobre um dia. */
export interface DayFacts {
  day: string;
  /** Dia da última ação (conclusão ou foco) até este dia, inclusive; `null` se nunca houve. */
  lastActionDay: string | null;
  /** Dia em que o jogo começou (vale como "última ação" quando não há nenhuma). */
  startedDay: string;
  /** Dias de prazo das tarefas que estavam abertas neste dia. */
  openDeadlineDays: string[];
}

export interface DayPenalty {
  hp: number;
  explanation: string[];
}

/**
 * Perda do dia, ou `null`. Perde se: (a) passou da graça sem nenhuma ação, ou (b) alguma tarefa aberta está vencida há
 * mais que a graça. Os dois motivos juntos ainda custam uma perda só.
 */
export function dayPenalty(facts: DayFacts, graceHours: number, lossPerDay: number): DayPenalty | null {
  const grace = graceDays(graceHours);
  const loss = Math.max(0, Math.round(Number(lossPerDay) || 0));
  if (loss === 0) return null;
  const explanation: string[] = [];

  const reference = facts.lastActionDay ?? facts.startedDay;
  if (diffDays(reference, facts.day) > grace) {
    explanation.push('Dia sem nenhuma ação depois do período de graça');
  }
  const lateBeyondGrace = facts.openDeadlineDays.filter((d) => diffDays(d, facts.day) > grace).length;
  if (lateBeyondGrace > 0) {
    explanation.push(
      lateBeyondGrace === 1
        ? 'Uma tarefa vencida há mais que o período de graça'
        : `${lateBeyondGrace} tarefas vencidas há mais que o período de graça`,
    );
  }
  return explanation.length ? { hp: -loss, explanation } : null;
}

/** Última ação até `day` (inclusive), dada a lista de dias com ação em ordem crescente. */
export function lastActionUntil(sortedActionDays: readonly string[], day: string): string | null {
  let found: string | null = null;
  for (const d of sortedActionDays) {
    if (d <= day) found = d;
    else break;
  }
  return found;
}
