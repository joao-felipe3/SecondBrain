import { createHash } from 'node:crypto';
import { addDays } from '../routine/routine.util';
import type { GiftOrigin, GiftStatus } from './schemas/relationship-gift.schema';

export const DEFAULT_DATE_LEAD_DAYS = [21, 7, 1] as const;

export interface StaggeredDateSchedule {
  nextOccurrence: string;
  daysUntil: number;
  alertDates: Array<{ leadDays: number; date: string; label: string }>;
  nextRemindAt: string | null;
}

export interface GiftTimelinePlan {
  buyByDate: string | null;
  wrapByDate: string | null;
  deliverByDate: string | null;
  deliveryRiskWarning: string | null;
}

export interface OffDateTreatCandidate {
  sourceKind: 'note' | 'gift';
  sourceId: string;
  title: string;
  hint: string;
}

export interface OffDateTreatSuggestion {
  enabled: boolean;
  /** Sugestão ocasional sem frequência fixa nem contagem de dias desde o último presente (Item 21). */
  suggestion: OffDateTreatCandidate | null;
}

function diffDays(fromKey: string, toKey: string): number {
  const a = Date.parse(`${fromKey.slice(0, 10)}T12:00:00.000Z`);
  const b = Date.parse(`${toKey.slice(0, 10)}T12:00:00.000Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function leadLabel(days: number): string {
  if (days === 1) return 'Véspera (1 dia antes)';
  if (days === 7) return '1 semana antes';
  if (days === 14) return '2 semanas antes';
  if (days === 21) return '3 semanas antes';
  return `${days} dias antes`;
}

export function normalizeLeadDays(raw?: readonly number[]): number[] {
  const source = raw?.length ? raw : [...DEFAULT_DATE_LEAD_DAYS];
  const unique = [...new Set(source.map((d) => Math.max(0, Math.min(90, Math.round(d)))))];
  return unique.sort((a, b) => b - a);
}

interface DateInput {
  monthDay: string | null;
  exactDate: string | null;
  recurringYearly: boolean;
  leadDays?: readonly number[];
}

const monthDayOf = (input: DateInput): string | null =>
  input.recurringYearly ? (input.monthDay ?? input.exactDate?.slice(5, 10) ?? null) : null;

/** 29 de fevereiro cai no dia 28 nos anos que não o têm. */
function inYear(year: number, monthDay: string): string {
  const day = `${year}-${monthDay}`;
  if (monthDay !== '02-29') return day;
  return new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? day : `${year}-02-28`;
}

const YEARS_AHEAD = 5;

/**
 * Os dias de aviso de vários anos: com o cofre trancado o servidor não sabe calcular o ano seguinte, então eles ficam
 * prontos.
 */
export function computeRemindDays(input: DateInput, todayKey: string): string[] {
  const { nextOccurrence, nextRemindAt } = computeStaggeredDateSchedule(input, todayKey);
  const monthDay = monthDayOf(input);
  const occurrences = monthDay
    ? Array.from({ length: YEARS_AHEAD }, (_, i) =>
        inYear(Number(nextOccurrence.slice(0, 4)) + i, monthDay),
      )
    : [nextOccurrence];
  const days = occurrences
    .flatMap((day) => normalizeLeadDays(input.leadDays).map((lead) => addDays(day, -lead)))
    .filter((day) => day >= todayKey);
  if (nextRemindAt) days.push(nextRemindAt);
  return [...new Set(days)].sort((a, b) => a.localeCompare(b));
}

/** Falta preparar os próximos anos: uma data antiga, ou uma cujos avisos prontos estão no fim. */
export function needsMoreRemindDays(
  remindDays: readonly string[] | undefined,
  input: DateInput,
  todayKey: string,
): boolean {
  if (!remindDays) return true;
  return monthDayOf(input) !== null && (remindDays.at(-1) ?? '') < addDays(todayKey, 2 * 365);
}

/**
 * Calcula a próxima ocorrência e os avisos escalonados (padrão 3 semanas, 1 semana, véspera — Item 15).
 */
export function computeStaggeredDateSchedule(input: DateInput, todayKey: string): StaggeredDateSchedule {
  const leads = normalizeLeadDays(input.leadDays);
  let nextOccurrence = input.exactDate ?? todayKey;

  const monthDay = monthDayOf(input);
  if (monthDay) {
    const year = Number(todayKey.slice(0, 4));
    const thisYear = inYear(year, monthDay);
    nextOccurrence = thisYear >= todayKey ? thisYear : inYear(year + 1, monthDay);
  }

  const daysUntil = diffDays(todayKey, nextOccurrence);
  const alertDates = leads.map((lead) => ({
    leadDays: lead,
    date: addDays(nextOccurrence, -lead),
    label: leadLabel(lead),
  }));

  const upcomingAlerts = alertDates
    .map((a) => a.date)
    .filter((d) => d >= todayKey)
    .sort((a, b) => a.localeCompare(b));

  const nextRemindAt = upcomingAlerts[0] ?? (nextOccurrence >= todayKey ? nextOccurrence : null);

  return {
    nextOccurrence,
    daysUntil,
    alertDates,
    nextRemindAt,
  };
}

const ORIGIN_RANK: Record<GiftOrigin, number> = {
  she_asked: 0,
  my_idea: 1,
  ai_suggestion: 2,
};

/**
 * "Ela pediu" sempre aparece no topo, à frente das ideias da pessoa e da IA (Item 17).
 */
export function sortGiftIdeas<T extends { origin: GiftOrigin; status: GiftStatus; createdAt: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => {
    const aGiven = a.status === 'given' ? 1 : 0;
    const bGiven = b.status === 'given' ? 1 : 0;
    if (aGiven !== bGiven) return aGiven - bGiven;
    const rankDiff = (ORIGIN_RANK[a.origin] ?? 9) - (ORIGIN_RANK[b.origin] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/**
 * Planejamento de compra, embrulho e entrega com alerta antes de o prazo estourar (Item 19).
 */
export function computeGiftTimeline(
  input: {
    targetDate: string | null;
    deliveryLeadDays: number;
    status: GiftStatus;
    buyByDate?: string | null;
    wrapByDate?: string | null;
    deliverByDate?: string | null;
  },
  todayKey: string,
): GiftTimelinePlan {
  if (!input.targetDate) {
    return {
      buyByDate: input.buyByDate ?? null,
      wrapByDate: input.wrapByDate ?? null,
      deliverByDate: input.deliverByDate ?? null,
      deliveryRiskWarning: null,
    };
  }

  const lead = Math.max(0, Math.min(90, Math.round(input.deliveryLeadDays || 0)));
  const deliverByDate = input.deliverByDate ?? input.targetDate;
  const wrapByDate = input.wrapByDate ?? addDays(deliverByDate, -1);
  const buyByDate = input.buyByDate ?? addDays(deliverByDate, -(lead + 2));

  let deliveryRiskWarning: string | null = null;
  if (input.status === 'idea' || input.status === 'planned') {
    const daysToBuy = diffDays(todayKey, buyByDate);
    if (daysToBuy < 0) {
      deliveryRiskWarning =
        'O prazo confortável de entrega já passou — vale checar retirada local ou presente-experiência.';
    } else if (daysToBuy <= 3) {
      deliveryRiskWarning = `Comprar até ${buyByDate.slice(8, 10)}/${buyByDate.slice(5, 7)} para chegar antes da data sem correria.`;
    }
  }

  return { buyByDate, wrapByDate, deliverByDate, deliveryRiskWarning };
}

/**
 * Mimo fora de data (Item 21):
 * - pode ser desligado (`enabled = false`);
 * - não tem frequência fixa (dispara ocasionalmente por hash não-periódico);
 * - nunca mostra há quanto tempo foi o último presente.
 */
export function pickOffDateTreatSuggestion(input: {
  enabled: boolean;
  seedKey: string;
  todayKey: string;
  candidates: readonly OffDateTreatCandidate[];
  forcePreview?: boolean;
}): OffDateTreatSuggestion {
  if (!input.enabled || input.candidates.length === 0) {
    return { enabled: input.enabled, suggestion: null };
  }

  const digest = createHash('sha256').update(`${input.seedKey}:${input.todayKey}`).digest();
  // Ocasional (~35% dos dias) sem intervalo rígido, a menos que o usuário peça "ver uma ideia agora".
  const shouldShowToday = input.forcePreview === true || digest[0] % 100 < 35;
  if (!shouldShowToday) {
    return { enabled: true, suggestion: null };
  }

  const idx = digest[1] % input.candidates.length;
  return { enabled: true, suggestion: input.candidates[idx] };
}
