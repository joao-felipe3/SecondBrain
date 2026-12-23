import { addDays, localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { DOPAMINE_CATEGORY_LABELS, type DopamineCategoryId } from './dopamine-sources.util';
import type { IfThenActionType, IfThenTriggerType } from './intervention-types';

/**
 * Relatório semanal do Guardião (Fase 13, item 11): só fatos dos últimos 7 dias, sem nota nem julgamento, e no máximo
 * uma sugestão de regra. Tudo é conta local; nada vai para a IA.
 */
export const REPORT_DAYS = 7;
const PEAK_HOURS = 2;
/** Menos que isto é acaso, não horário de pico. */
const PEAK_MIN_SECONDS = 15 * 60;
const PEAK_MIN_SHARE = 0.25;
const SUGGEST_MIN_SECONDS = 30 * 60;
const SUGGEST_MIN_VISITS = 5;
const AFTER_FOCUS_MS = 10 * 60_000;

export interface ReportSignal {
  dopamineCategory: DopamineCategoryId;
  durationSeconds: number;
  occurredAt: Date;
  dayKey: string;
  continuation: boolean;
}

export interface ReportSession {
  kind: string;
  startedAt: Date;
  endedAt: Date;
}

export interface ReportRule {
  enabled: boolean;
  trigger: { type: IfThenTriggerType; category?: DopamineCategoryId | null };
  action: { type: IfThenActionType };
}

/** O que acontecia quando a visita começou. */
export type VisitMoment = 'focus' | 'break' | 'after-focus' | 'other';

export interface RuleSuggestion {
  reason: string;
  name: string;
  trigger: { type: 'dopamine-source'; category: DopamineCategoryId };
  action: { type: 'show-intention'; message: string };
  cooldownMinutes: number;
}

export interface GuardianReport {
  from: string;
  to: string;
  totalSeconds: number;
  /** Os 7 dias anteriores; `null` se não houve registro neles. */
  previousSeconds: number | null;
  categories: Array<{ id: DopamineCategoryId; seconds: number; visits: number }>;
  days: Array<{ dayKey: string; seconds: number }>;
  peak: { startHour: number; endHour: number; seconds: number; category: DopamineCategoryId } | null;
  moments: Record<VisitMoment, number>;
  suggestion: RuleSuggestion | null;
}

/** Os três números da trava das fontes (extensão da Fase 6, RF21), sem julgamento. */
export interface LockWeek {
  /** Minutos abertos de verdade, com passe pago ou grátis. */
  passMinutes: number;
  freePasses: number;
  emergencies: number;
}

/** `null` em quem não usou a trava nestes dias. */
export type GuardianWeek = GuardianReport & { lock: LockWeek | null };

const isFocus = (kind: string) => kind === 'focus' || kind === 'maker' || kind === 'sprint';

function momentOf(at: number, sessions: readonly ReportSession[]): VisitMoment {
  let afterFocus = false;
  for (const session of sessions) {
    const start = session.startedAt.getTime();
    const end = session.endedAt.getTime();
    if (at >= start && at < end) return isFocus(session.kind) ? 'focus' : 'break';
    if (isFocus(session.kind) && at >= end && at - end <= AFTER_FOCUS_MS) afterFocus = true;
  }
  return afterFocus ? 'after-focus' : 'other';
}

/** Segundos de cada hora local (0 a 23); uma visita que passa da hora é dividida. */
function byHour(signals: readonly ReportSignal[], tz: number): Array<Map<DopamineCategoryId, number>> {
  const hours = Array.from({ length: 24 }, () => new Map<DopamineCategoryId, number>());
  for (const { occurredAt, durationSeconds, dopamineCategory } of signals) {
    let at = Math.floor(occurredAt.getTime() / 1000) - tz * 60;
    let left = durationSeconds;
    while (left > 0) {
      const step = Math.min(left, 3600 - (at % 3600));
      const hour = hours[Math.floor(at / 3600) % 24];
      hour.set(dopamineCategory, (hour.get(dopamineCategory) ?? 0) + step);
      at += step;
      left -= step;
    }
  }
  return hours;
}

function peakOf(signals: readonly ReportSignal[], total: number, tz: number): GuardianReport['peak'] {
  const hours = byHour(signals, tz);
  let best: GuardianReport['peak'] = null;
  for (let start = 0; start < 24; start += 1) {
    const sum = new Map<DopamineCategoryId, number>();
    for (let i = 0; i < PEAK_HOURS; i += 1) {
      for (const [id, seconds] of hours[(start + i) % 24]) sum.set(id, (sum.get(id) ?? 0) + seconds);
    }
    const seconds = [...sum.values()].reduce((a, b) => a + b, 0);
    if (seconds <= (best?.seconds ?? 0)) continue;
    const [category] = [...sum].sort((a, b) => b[1] - a[1])[0];
    best = { startHour: start, endHour: (start + PEAK_HOURS) % 24, seconds, category };
  }
  if (!best || best.seconds < PEAK_MIN_SECONDS || best.seconds < total * PEAK_MIN_SHARE) return null;
  return best;
}

/** A categoria que mais apareceu e ainda não tem uma regra que mostre a intenção. */
function suggest(
  categories: GuardianReport['categories'],
  rules: readonly ReportRule[],
): RuleSuggestion | null {
  const covered = (id: DopamineCategoryId) =>
    rules.some(
      ({ enabled, trigger, action }) =>
        enabled &&
        trigger.type === 'dopamine-source' &&
        (!trigger.category || trigger.category === id) &&
        (action.type === 'show-intention' || action.type === 'soft-block'),
    );
  const found = categories.find(
    ({ id, seconds, visits }) =>
      seconds >= SUGGEST_MIN_SECONDS && visits >= SUGGEST_MIN_VISITS && !covered(id),
  );
  if (!found) return null;
  const label = DOPAMINE_CATEGORY_LABELS[found.id];
  return {
    reason: `Você abriu ${label} ${found.visits} vezes nesta semana. Quer uma pergunta rápida antes de entrar?`,
    name: `Se eu abrir ${label}`,
    trigger: { type: 'dopamine-source', category: found.id },
    action: { type: 'show-intention', message: 'O que eu vim fazer aqui?' },
    cooldownMinutes: 60,
  };
}

export function reportRange(now: Date, tzOffsetMinutes: number) {
  const to = localDayKey(now, normalizeTzOffset(tzOffsetMinutes));
  return { to, from: addDays(to, 1 - REPORT_DAYS), previousFrom: addDays(to, 1 - 2 * REPORT_DAYS) };
}

export function buildGuardianReport(input: {
  signals: readonly ReportSignal[];
  sessions: readonly ReportSession[];
  rules: readonly ReportRule[];
  now: Date;
  tzOffsetMinutes: number;
}): GuardianReport {
  const tz = normalizeTzOffset(input.tzOffsetMinutes);
  const { from, to, previousFrom } = reportRange(input.now, tz);
  const week = input.signals.filter((s) => s.dayKey >= from && s.dayKey <= to);
  const before = input.signals.filter((s) => s.dayKey >= previousFrom && s.dayKey < from);
  const sum = (list: readonly ReportSignal[]) => list.reduce((acc, s) => acc + s.durationSeconds, 0);
  const totalSeconds = sum(week);

  const byCategory = new Map<DopamineCategoryId, { seconds: number; visits: number }>();
  const moments: Record<VisitMoment, number> = { focus: 0, break: 0, 'after-focus': 0, other: 0 };
  for (const signal of week) {
    const row = byCategory.get(signal.dopamineCategory) ?? { seconds: 0, visits: 0 };
    row.seconds += signal.durationSeconds;
    if (!signal.continuation) {
      row.visits += 1;
      moments[momentOf(signal.occurredAt.getTime(), input.sessions)] += 1;
    }
    byCategory.set(signal.dopamineCategory, row);
  }
  const categories = [...byCategory]
    .map(([id, row]) => ({ id, ...row }))
    .sort((a, b) => b.seconds - a.seconds);

  return {
    from,
    to,
    totalSeconds,
    previousSeconds: before.length ? sum(before) : null,
    categories,
    days: Array.from({ length: REPORT_DAYS }, (_, i) => {
      const dayKey = addDays(from, i);
      return { dayKey, seconds: sum(week.filter((s) => s.dayKey === dayKey)) };
    }),
    peak: peakOf(week, totalSeconds, tz),
    moments,
    suggestion: suggest(categories, input.rules),
  };
}
