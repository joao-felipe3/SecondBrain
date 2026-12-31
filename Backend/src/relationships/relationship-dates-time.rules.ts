import { addDays } from '../routine/routine.util';
import type {
  DateCostLevel,
  DateEnergyRequired,
  DateWeatherFit,
} from './schemas/relationship-date-idea.schema';

export interface DateIdeaView {
  id: string;
  personId: string;
  title: string;
  costLevel: DateCostLevel;
  estimatedCostBrl: number | null;
  durationMinutes: number;
  travelMinutes: number;
  weather: DateWeatherFit;
  energyRequired: DateEnergyRequired;
  needsReservation: boolean;
  reservationLeadDays: number;
  reservationInfo: string;
  tried: boolean;
  wantToRepeat: boolean;
  notes: string;
  createdAt: string;
}

export interface DateSuggestionItem {
  idea: DateIdeaView;
  totalMinutesWithTravel: number;
  score: number;
  reasons: string[];
  reservationReminder: string | null;
  travelReminder: string | null;
}

export interface DateSuggestionContext {
  date: string;
  energyScore: number;
  energyLevel: DateEnergyRequired;
  availableMinutes: number | null;
  maxBudgetBrl: number | null;
  weather: DateWeatherFit;
  onlyNewTogether: boolean;
}

export interface NextWeekDaySummary {
  date: string;
  freeMinutes: number;
  bestSlotStartMinute: number | null;
  bestSlotDurationMinutes: number;
}

export interface NextWeekSpaceWarning {
  shouldWarn: boolean;
  message: string | null;
  busyDaysCount: number;
  averageFreeMinutes: number;
  scheduledProtectedCount: number;
  suggestedSlots: Array<{ date: string; startMinute: number; freeMinutes: number }>;
}

const ENERGY_RANK: Record<DateEnergyRequired, number> = { low: 1, medium: 2, high: 3 };

/** Mapeia Energia do Herói (0–100, Fase 14) para faixa de esforço do encontro. */
export function mapHeroEnergyToLevel(energyScore: number): DateEnergyRequired {
  if (energyScore < 40) return 'low';
  if (energyScore < 70) return 'medium';
  return 'high';
}

function approxCostBrl(idea: DateIdeaView): number {
  if (typeof idea.estimatedCostBrl === 'number' && Number.isFinite(idea.estimatedCostBrl)) {
    return idea.estimatedCostBrl;
  }
  if (idea.costLevel === 'free') return 0;
  if (idea.costLevel === 'low') return 60;
  if (idea.costLevel === 'medium') return 160;
  return 320;
}

function matchesWeather(ideaWeather: DateWeatherFit, dayWeather: DateWeatherFit): boolean {
  if (dayWeather === 'any' || ideaWeather === 'any') return true;
  return ideaWeather === dayWeather;
}

function buildReminders(idea: DateIdeaView): {
  reservationReminder: string | null;
  travelReminder: string | null;
} {
  const reservationReminder = idea.needsReservation
    ? idea.reservationLeadDays > 0
      ? `Lembrar de reservar com ${idea.reservationLeadDays} dia(s) de antecedência${idea.reservationInfo ? ` (${idea.reservationInfo})` : ''}.`
      : `Precisa de reserva${idea.reservationInfo ? ` (${idea.reservationInfo})` : ''}.`
    : null;
  const travelReminder =
    idea.travelMinutes > 0
      ? `Conte ~${idea.travelMinutes} min de ida e ${idea.travelMinutes} min de volta (${idea.travelMinutes * 2} min de deslocamento).`
      : null;
  return { reservationReminder, travelReminder };
}

function scoreIdea(idea: DateIdeaView, ctx: DateSuggestionContext): DateSuggestionItem | null {
  if (ctx.onlyNewTogether && idea.tried) return null;
  if (!matchesWeather(idea.weather, ctx.weather)) return null;

  const totalMinutesWithTravel = idea.durationMinutes + Math.max(0, idea.travelMinutes) * 2;
  if (ctx.availableMinutes !== null && totalMinutesWithTravel > ctx.availableMinutes) return null;
  if (ctx.maxBudgetBrl !== null && approxCostBrl(idea) > ctx.maxBudgetBrl) return null;
  if (ENERGY_RANK[idea.energyRequired] > ENERGY_RANK[ctx.energyLevel]) return null;

  let score = 50;
  const reasons: string[] = [];

  if (!idea.tried) {
    score += 20;
    reasons.push('Algo novo juntos');
  } else if (idea.wantToRepeat) {
    score += 12;
    reasons.push('Vocês querem repetir');
  }

  if (idea.energyRequired === ctx.energyLevel) {
    score += 12;
    reasons.push('Combina com sua Energia atual');
  } else {
    reasons.push('Leve para a sua Energia atual');
  }

  if (ctx.availableMinutes !== null) {
    reasons.push(`Cabe nos ${ctx.availableMinutes} min livres (com deslocamento)`);
  }

  const { reservationReminder, travelReminder } = buildReminders(idea);
  return {
    idea,
    totalMinutesWithTravel,
    score,
    reasons,
    reservationReminder,
    travelReminder,
  };
}

/**
 * Sugere encontros compatíveis com tempo livre do dia, orçamento, clima e Energia (Item 24).
 */
export function suggestDateIdeas(
  ideas: DateIdeaView[],
  ctx: DateSuggestionContext,
  limit = 5,
): DateSuggestionItem[] {
  return ideas
    .map((idea) => scoreIdea(idea, ctx))
    .filter((item): item is DateSuggestionItem => item !== null)
    .sort((a, b) => b.score - a.score || a.totalMinutesWithTravel - b.totalMinutesWithTravel)
    .slice(0, limit);
}

/**
 * Aviso antes de faltar tempo (Item 27): analisa APENAS a lotação da agenda da semana que vem.
 * Nunca culpa nem comenta sobre a relação — fala estritamente de horários livres na agenda.
 */
export function evaluateNextWeekSpace(
  days: NextWeekDaySummary[],
  scheduledProtectedCount: number,
): NextWeekSpaceWarning {
  if (days.length === 0) {
    return {
      shouldWarn: false,
      message: null,
      busyDaysCount: 0,
      averageFreeMinutes: 0,
      scheduledProtectedCount,
      suggestedSlots: [],
    };
  }

  const busyDaysCount = days.filter((d) => d.freeMinutes <= 120).length;
  const totalFree = days.reduce((sum, d) => sum + d.freeMinutes, 0);
  const averageFreeMinutes = Math.round(totalFree / days.length);

  const suggestedSlots = days
    .filter((d) => d.bestSlotStartMinute !== null && d.bestSlotDurationMinutes >= 60)
    .sort((a, b) => b.bestSlotDurationMinutes - a.bestSlotDurationMinutes)
    .slice(0, 3)
    .map((d) => ({
      date: d.date,
      startMinute: d.bestSlotStartMinute as number,
      freeMinutes: d.bestSlotDurationMinutes,
    }));

  const isPacked = busyDaysCount >= 4 || averageFreeMinutes <= 120;
  const shouldWarn = scheduledProtectedCount === 0 && isPacked;

  return {
    shouldWarn,
    message: shouldWarn
      ? `A próxima semana está bem cheia na agenda (${busyDaysCount} de ${days.length} dias com pouco tempo livre) e ainda sem nenhum bloco reservado. Vale separar um horário agora antes que os dias fechem.`
      : null,
    busyDaysCount,
    averageFreeMinutes,
    scheduledProtectedCount,
    suggestedSlots,
  };
}

/** O que a rotina e o Guardião reservam: o encontro com a ida e a volta. */
export function spanWithTravel(
  startMinute: number,
  durationMinutes: number,
  travelMinutes: number,
): { startMinute: number; durationMinutes: number } {
  const travel = Math.max(0, travelMinutes);
  // a ida não passa para o dia anterior
  const start = Math.max(0, startMinute - travel);
  return {
    startMinute: start,
    durationMinutes: Math.min(1440, startMinute - start + durationMinutes + travel),
  };
}

/** A primeira data do ritual: o próximo dia da semana escolhido, a partir da data informada. */
export function firstOnWeekday(date: string, weekday: number | null | undefined): string {
  if (typeof weekday !== 'number') return date;
  const current = new Date(`${date}T12:00:00.000Z`).getUTCDay();
  return addDays(date, (weekday - current + 7) % 7);
}

/** Converte `YYYY-MM-DD`, minuto inicial local e duração em instantes UTC para `ProtectedWindow`. */
export function computeProtectedWindowBounds(
  date: string,
  startMinute: number,
  durationMinutes: number,
  tzOffsetMinutes = 0,
): { startAt: Date; endAt: Date } {
  const [y, m, d] = date.split('-').map(Number);
  const startUtcMs = Date.UTC(y, m - 1, d, 0, startMinute + tzOffsetMinutes, 0, 0);
  const endUtcMs = startUtcMs + Math.max(10, durationMinutes) * 60_000;
  return { startAt: new Date(startUtcMs), endAt: new Date(endUtcMs) };
}
