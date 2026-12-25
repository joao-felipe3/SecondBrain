// Regras do HP (item 4): perda leve, só depois do período de graça, e nunca mais de uma perda por dia. O cálculo é feito
// sob demanda (ao ler o snapshot), dia a dia, para os dias já fechados que ainda não foram acertados — sem cron.
import { NEVER_ABSENT, type AbsentDays } from '../../shared/absence/absence.util';
import { addDays, diffDays } from './game-days.util';

/** No máximo quantos dias para trás um acerto olha (depois de uma ausência longa o HP já está no piso). */
export const MAX_SETTLE_DAYS = 14;

/** Período de graça em dias inteiros (48 h = 2 dias). */
export const graceDays = (graceHours: number): number =>
  Math.max(0, Math.ceil((Number(graceHours) || 0) / 24));

/** Dias fechados (até ontem) ainda não acertados, do mais antigo ao mais novo, no máximo `max`. */
export function daysToSettle(
  settledThrough: string,
  today: string,
  max: number = MAX_SETTLE_DAYS,
): string[] {
  const yesterday = addDays(today, -1);
  const total = diffDays(settledThrough, yesterday);
  if (total <= 0) return [];
  const count = Math.min(total, max);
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
 * Perda do dia, ou `null`. Perde se: (a) passou da graça sem nenhuma ação, ou (b) alguma tarefa aberta saiu da graça
 * neste dia: cada atraso cobra uma vez só, e não todo dia (Fase 17B, item 23). Os dois motivos juntos ainda custam uma
 * perda só. Dia de ausência não perde nada nem gasta a graça.
 */
export function dayPenalty(
  facts: DayFacts,
  graceHours: number,
  lossPerDay: number,
  absent: AbsentDays = NEVER_ABSENT,
): DayPenalty | null {
  const grace = graceDays(graceHours);
  const loss = Math.max(0, Math.round(Number(lossPerDay) || 0));
  if (loss === 0 || absent.has(facts.day)) return null;
  const explanation: string[] = [];

  const reference = facts.lastActionDay ?? facts.startedDay;
  if (absent.elapsed(reference, facts.day) > grace) {
    explanation.push('Dia sem nenhuma ação depois do período de graça');
  }
  const outOfGrace = facts.openDeadlineDays.filter(
    (due) => absent.elapsed(absent.dueOn(due), facts.day) === grace + 1,
  ).length;
  if (outOfGrace > 0) {
    explanation.push(
      outOfGrace === 1
        ? 'Uma tarefa vencida passou do período de graça'
        : `${outOfGrace} tarefas vencidas passaram do período de graça`,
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
