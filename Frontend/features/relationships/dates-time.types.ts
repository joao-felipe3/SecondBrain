export type DateCostLevel = 'free' | 'low' | 'medium' | 'high';
export type DateWeatherFit = 'indoor' | 'outdoor' | 'any';
export type DateEnergyRequired = 'low' | 'medium' | 'high';
export type ProtectedBlockStatus = 'scheduled' | 'completed' | 'cancelled';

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

export interface DateSuggestionsResponse {
  context: {
    date: string;
    energyScore: number;
    energyLevel: DateEnergyRequired;
    availableMinutes: number | null;
    maxBudgetBrl: number | null;
    weather: DateWeatherFit;
    onlyNewTogether: boolean;
  };
  suggestions: DateSuggestionItem[];
}

export interface ProtectedBlockView {
  id: string;
  personId: string;
  title: string;
  date: string;
  startMinute: number;
  durationMinutes: number;
  travelMinutes: number;
  isRitual: boolean;
  recurrenceWeeklyDay: number | null;
  silenceGuardian: boolean;
  muteWorkNotices: boolean;
  status: ProtectedBlockStatus;
  routineCommitmentId: string | null;
  dateIdeaId: string | null;
  needsReservation: boolean;
  reservationDone: boolean;
  reservationLeadDays: number;
  notes: string;
  createdAt: string;
}

export interface NextWeekSpaceWarning {
  shouldWarn: boolean;
  message: string | null;
  busyDaysCount: number;
  averageFreeMinutes: number;
  scheduledProtectedCount: number;
  suggestedSlots: Array<{ date: string; startMinute: number; freeMinutes: number }>;
}

export const DATE_COST_LABELS: Record<DateCostLevel, string> = {
  free: 'Gratuito',
  low: 'Baixo',
  medium: 'Médio',
  high: 'Especial',
};

export const DATE_WEATHER_LABELS: Record<DateWeatherFit, string> = {
  any: 'Qualquer clima',
  indoor: 'Lugar fechado / chuva',
  outdoor: 'Ar livre / sol',
};

export const DATE_ENERGY_LABELS: Record<DateEnergyRequired, string> = {
  low: 'Energia baixa',
  medium: 'Energia média',
  high: 'Energia alta',
};

export function formatMinuteOfDay(minute: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minute)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** "19:30" em minutos do dia; sem horário válido, 19:30. */
export function parseTimeToMinute(time: string): number {
  const [h, m] = time.split(':').map(Number);
  if (h === undefined || m === undefined || !Number.isFinite(h) || !Number.isFinite(m)) return 1170;
  return Math.max(0, Math.min(1439, h * 60 + m));
}
