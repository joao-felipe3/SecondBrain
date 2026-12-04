// Tipos e textos da retrospectiva e do ritmo da revisão semanal (dados de `GET /weekly-review`; ver
// `weekly-retrospective.util.ts` no Backend). Só formatação: nenhuma conta de regra aqui.

export interface RetroDay {
  day: string;
  focusMinutes: number;
  tasksDone: number;
}

export interface RetroProject {
  projectId: string | null;
  name: string;
  color?: string;
  focusMinutes: number;
  tasksDone: number;
}

export interface Retrospective {
  from: string;
  to: string;
  days: RetroDay[];
  completedCount: number;
  completed: Array<{ id: string; name: string; projectId: string | null; day: string }>;
  focusMinutes: number;
  pomodoros: number;
  interrupted: number;
  activeDays: number;
  bestDay: { day: string; focusMinutes: number } | null;
  byProject: RetroProject[];
}

export type PaceStatus = 'on_track' | 'tight' | 'late' | 'no_plan';

export interface ProjectRhythm {
  projectId: string;
  name: string;
  color?: string;
  status: PaceStatus;
  deadline: string | null;
  remainingHours: number;
  weeklyPlanned: number;
  weeklyActual: number | null;
  requiredWeekly: number | null;
  finishAtActualPace: string | null;
  slackWeeksActual: number | null;
  currentWaveDelayDays: number | null;
  hoursThisWeek: number;
  goalProgress: number | null;
  advice: string;
}

export interface WeeklyReviewSummary {
  retrospective: Retrospective;
  projects: ProjectRhythm[];
}

/** "35 min", "1 h", "1 h 05 min". */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')} min`;
}

/** Horas com vírgula e no máximo uma casa: 5 → "5 h", 3.5 → "3,5 h". */
export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${String(rounded).replace('.', ',')} h`;
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Dia da semana abreviado de um dia AAAA-MM-DD. */
export function weekdayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAYS[new Date(y!, m! - 1, d!, 12).getDay()]!;
}

export const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export const PACE_LABEL: Record<PaceStatus, string> = {
  on_track: 'No prazo',
  tight: 'Folga curta',
  late: 'Atrasado',
  no_plan: 'Sem plano',
};

/** Altura (0 a 100) da barra de cada dia, em relação ao melhor dia da semana. */
export function barHeights(days: RetroDay[]): number[] {
  const max = Math.max(0, ...days.map((d) => d.focusMinutes));
  return days.map((d) => (max > 0 ? Math.round((d.focusMinutes / max) * 100) : 0));
}

/** Quanto da meta semanal foi cumprido, em % limitado a 100 para a barra. */
export const goalPercent = (progress: number | null): number =>
  progress === null ? 0 : Math.min(100, Math.round(progress * 100));
