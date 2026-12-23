// O que a pessoa conta de si (Fase 15B, item 27): tipos e textos, sem Vue.

export type Limit = 'little-time' | 'changing-hours' | 'irregular-sleep' | 'interruptions';
export type BestTime = 'dawn' | 'morning' | 'afternoon' | 'night' | 'varies';

export interface SelfProfile {
  goal: string | null;
  limits: Limit[];
  bestTime: BestTime | null;
}

export const GOAL_MAX = 120;

export const LIMIT_LABELS: Record<Limit, string> = {
  'little-time': 'Pouco tempo livre',
  'changing-hours': 'Horários que mudam',
  'irregular-sleep': 'Sono irregular',
  interruptions: 'Interrupções',
};

export const TIME_LABELS: Record<BestTime, string> = {
  morning: 'De manhã',
  afternoon: 'À tarde',
  night: 'À noite',
  dawn: 'De madrugada',
  varies: 'Varia muito',
};

/** Os blocos de 6 h do servidor, a partir da meia-noite. */
const PERIOD_OF: Partial<Record<BestTime, number>> = { dawn: 0, morning: 1, afternoon: 2, night: 3 };
const PERIODS = ['de madrugada', 'de manhã', 'à tarde', 'à noite'];

export const isComplete = (said: SelfProfile | null): boolean =>
  !!said?.goal && said.limits.length > 0 && !!said.bestTime;

/** O que a pessoa contou, uma linha por resposta. `focusPeriod`: onde o foco registrado mais cai. */
export function saidText(said: SelfProfile | null, focusPeriod: number | null): string[] {
  if (!said) return [];
  const lines: string[] = [];
  if (said.goal) lines.push(`Objetivo: ${said.goal}`);
  if (said.limits.length) {
    lines.push(
      `Atrapalha a rotina: ${said.limits.map((l) => LIMIT_LABELS[l].toLowerCase()).join(', ')}.`,
    );
  }
  if (said.bestTime === 'varies') lines.push('A hora em que você rende mais varia muito.');
  else if (said.bestTime) {
    const period = PERIOD_OF[said.bestTime]!;
    const differs = focusPeriod !== null && focusPeriod !== period;
    lines.push(
      differs
        ? `Você acha que rende mais ${PERIODS[period]}, mas foca mais ${PERIODS[focusPeriod]}.`
        : `Você acha que rende mais ${PERIODS[period]}.`,
    );
  }
  return lines;
}
