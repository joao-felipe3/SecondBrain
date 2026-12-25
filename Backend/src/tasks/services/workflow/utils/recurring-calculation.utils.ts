import { RecurringRuleDto } from '../../../dto/task/create-task.dto';
import { normalizeRecurringRule } from './recurring-validation.utils';
import { isRecurringDateExcluded } from './recurring-exception.utils';
import { isWeeklyGoal } from './weekly-goal.utils';
import { addDays, addMonths, toDateKey } from './recurring-dates.utils';

const WORKDAYS = [1, 2, 3, 4, 5];
/** Trava dos laços: uma regra impossível (ex.: todas as datas em exceção) termina sem data. */
const MAX_STEPS = 400;
const MAX_JUMPS = 5000;

// ===========================================================================
// Recurrence Date Calculation Utils
// ===========================================================================

/** A data seguinte da regra, sempre depois de `referenceDate`; `null` quando a recorrência acabou. */
export function calculateNextRecurringDate(
  referenceDate: Date,
  recurringRule: RecurringRuleDto,
): Date | null {
  const rule = lenientRule(recurringRule);
  const base = new Date(referenceDate);
  base.setSeconds(0, 0);

  const endDate = getRecurringEndDate(rule);
  if (isAfterRecurringEnd(base, endDate)) return null;

  if (rule.frequency === 'monthly') return calculateMonthlyRecurringDate(base, rule, endDate);
  if (isWeekBased(rule) && getAllowedDays(rule)) return calculateWeekdaysOfWeeks(base, rule, endDate);
  return calculateSteppedRecurringDate(base, rule, endDate);
}

/**
 * Mensal: cai sempre no dia da série (`dayOfMonth`), ou no último dia do mês que não o tem. Sem guardar o dia, uma
 * série do dia 31 passaria a cair no dia 28 depois de fevereiro.
 */
export function calculateMonthlyRecurringDate(
  base: Date,
  rule: RecurringRuleDto,
  endDate?: Date,
): Date | null {
  const day = rule.dayOfMonth ?? base.getUTCDate();
  for (let step = 1; step <= MAX_STEPS; step++) {
    const candidate = addMonths(base, step * rule.interval, day);
    if (isAfterRecurringEnd(candidate, endDate)) return null;
    if (!isRecurringDateExcluded(candidate, rule)) return candidate;
  }
  return null;
}

/** Semanal/quinzenal com dias marcados: o próximo dia marcado desta semana (seg–dom) ou, se acabou, `interval` semanas depois. */
function calculateWeekdaysOfWeeks(base: Date, rule: RecurringRuleDto, endDate?: Date): Date | null {
  const allowed = getAllowedDays(rule)!;
  const monday = addDays(base, -((base.getUTCDay() + 6) % 7));

  for (let round = 0; round <= MAX_STEPS; round++) {
    const week = addDays(monday, round * getRecurringStepDays(rule));
    for (let offset = 0; offset < 7; offset++) {
      const probe = addDays(week, offset);
      if (probe.getTime() <= base.getTime() || !allowed.includes(probe.getUTCDay())) continue;
      if (isAfterRecurringEnd(probe, endDate)) return null;
      if (!isRecurringDateExcluded(probe, rule)) return probe;
    }
  }
  return null;
}

export function calculateSteppedRecurringDate(
  base: Date,
  rule: RecurringRuleDto,
  endDate?: Date,
): Date | null {
  const step = getRecurringStepDays(rule);
  const allowedDays = getAllowedDays(rule);
  let probe = addDays(base, step);

  for (let tries = 0; tries < MAX_STEPS; tries++) {
    if (isAfterRecurringEnd(probe, endDate)) return null;
    const allowed = !allowedDays || allowedDays.includes(probe.getUTCDay());
    if (allowed && !isRecurringDateExcluded(probe, rule)) return probe;
    // sem dias marcados, a exceção pula uma volta inteira: andar um dia mudaria o dia da semana da série
    probe = addDays(probe, allowedDays ? 1 : step);
  }
  return null;
}

export function calculateFirstRecurringDate(
  startDate: Date,
  recurringRule: RecurringRuleDto,
): Date | null {
  const rule = lenientRule(recurringRule);
  const base = new Date(startDate);
  base.setSeconds(0, 0);

  const endDate = getRecurringEndDate(rule);
  if (isAfterRecurringEnd(base, endDate)) return null;

  const allowedDays = getAllowedDays(rule);
  const fits =
    (!allowedDays || allowedDays.includes(base.getUTCDay())) && !isRecurringDateExcluded(base, rule);
  if (fits) return base;
  return allowedDays
    ? findFirstAllowedRecurringDate(base, rule, endDate)
    : calculateNextRecurringDate(base, rule);
}

export function findFirstAllowedRecurringDate(
  base: Date,
  rule: RecurringRuleDto,
  endDate?: Date,
): Date | null {
  const allowedDays = getAllowedDays(rule);

  for (let offset = 0; offset < MAX_STEPS; offset++) {
    const probe = addDays(base, offset);

    if (isAfterRecurringEnd(probe, endDate)) return null;
    if (allowedDays && !allowedDays.includes(probe.getUTCDay())) continue;
    if (isRecurringDateExcluded(probe, rule)) continue;

    return probe;
  }

  return null;
}

export interface NextOccurrencePlan {
  date: Date;
  /** Datas da regra que passaram em branco entre a ocorrência atual e a próxima. */
  missed: number;
}

/**
 * A ocorrência seguinte de um hábito. `scheduled` é a data da regra, não o prazo: adiar uma ocorrência não desloca a
 * série. Se ela foi adiada (`movedTo`), a próxima vem depois da nova data. A próxima nunca nasce no passado: as datas
 * perdidas são puladas e contadas em `missed`.
 */
export function planNextOccurrence(
  scheduled: Date,
  rule: RecurringRuleDto,
  options: { todayKey: string; movedTo?: Date },
): NextOccurrencePlan | null {
  const movedKey =
    options.movedTo && toDateKey(options.movedTo) > toDateKey(scheduled)
      ? toDateKey(options.movedTo)
      : '';
  let next = calculateNextRecurringDate(scheduled, rule);
  let missed = 0;
  for (let jumps = 0; next && jumps < MAX_JUMPS; jumps++) {
    const key = toDateKey(next);
    if (key > movedKey && key >= options.todayKey) return { date: next, missed };
    if (key > movedKey) missed += 1;
    next = calculateNextRecurringDate(next, rule);
  }
  return null;
}

/** Fixa o que a regra tira da data de referência: o dia do mês da série mensal, ou desde quando vale a meta semanal. */
export function withSeriesDay(rule: RecurringRuleDto, reference: Date | string): RecurringRuleDto {
  if (isWeeklyGoal(rule)) return { ...rule, goalSince: rule.goalSince ?? new Date(reference) };
  if (rule.frequency !== 'monthly') return { ...rule, dayOfMonth: undefined };
  return { ...rule, dayOfMonth: rule.dayOfMonth ?? new Date(reference).getUTCDate() };
}

// ===========================================================================
// Date Helpers
// ===========================================================================

const lenientRule = (rule: RecurringRuleDto): RecurringRuleDto =>
  normalizeRecurringRule(rule, { allowPastEndDate: true, prunePastExceptions: false });

const isWeekBased = (rule: RecurringRuleDto): boolean =>
  rule.frequency === 'weekly' || rule.frequency === 'biweekly';

export function getRecurringEndDate(rule: RecurringRuleDto): Date | undefined {
  return rule.endDate instanceof Date ? rule.endDate : undefined;
}

/** O dia da data final ainda vale: só depois dele a recorrência acabou. */
export function isAfterRecurringEnd(date: Date, endDate?: Date): boolean {
  if (!endDate) return false;
  return toDateKey(date) > toDateKey(endDate);
}

export function getRecurringStepDays(rule: RecurringRuleDto): number {
  if (rule.frequency === 'weekdays') return 1;
  if (rule.frequency === 'weekly' || isWeeklyGoal(rule)) return rule.interval * 7;
  if (rule.frequency === 'biweekly') return rule.interval * 14;
  return rule.interval;
}

export function getAllowedDays(rule: RecurringRuleDto): number[] | null {
  if (rule.frequency === 'weekdays') return WORKDAYS;
  return Array.isArray(rule.daysOfWeek) && rule.daysOfWeek.length > 0 ? rule.daysOfWeek : null;
}
