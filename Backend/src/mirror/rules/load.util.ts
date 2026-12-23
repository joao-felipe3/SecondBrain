// Carga de trabalho (Fase 15B, Fatia 4, item 26), no modelo CTL/ATL/TSB. Regras puras.
// Carga de uma sessão = minutos x esforço (1 a 10) / 10: uma hora com esforço 5 vale 30 pontos.

/** Números provisórios, à espera do uso real (ver FASE-15B-PENDENCIAS.md). */
export const LOAD_TUNING = {
  /** Carga de base (crônica) e fadiga recente (aguda), em dias. */
  chronicDays: 42,
  acuteDays: 7,
  /** Antes disto o app diz que ainda não sabe. */
  minHistoryDays: 28,
  minWorkedDays: 10,
  /** Fadiga recente sobre a carga de base. */
  excess: 1.5,
  high: 1.3,
  light: 0.7,
  /** Sem resposta nem previsão, o meio da escala. */
  defaultRpe: 5,
  weeks: 6,
} as const;

export type LoadZone = 'light' | 'steady' | 'high' | 'excess';

export const sessionLoad = (minutes: number, rpe: number): number => (minutes * rpe) / 10;

/**
 * Média que dá mais peso aos dias recentes. A correção no fim tira o viés de começar do zero: sem ela, quem tem um mês
 * de histórico pareceria sempre em excesso.
 */
export function decayingAverage(daily: readonly number[], days: number): number {
  const keep = 1 - 1 / days;
  const sum = daily.reduce((average, load) => average * keep + load * (1 - keep), 0);
  return daily.length ? sum / (1 - keep ** daily.length) : 0;
}

export function zoneOf(acute: number, chronic: number): LoadZone {
  const ratio = chronic > 0 ? acute / chronic : 0;
  if (ratio >= LOAD_TUNING.excess) return 'excess';
  if (ratio >= LOAD_TUNING.high) return 'high';
  return ratio <= LOAD_TUNING.light ? 'light' : 'steady';
}

export interface LoadNumbers {
  /** Carga de base, fadiga recente e o saldo entre as duas, em pontos por dia. */
  chronic: number;
  acute: number;
  balance: number;
  zone: LoadZone;
}

/** `daily`: a carga de cada dia, do primeiro com trabalho até ontem. `null` quando ainda não há histórico. */
export function loadNumbers(daily: readonly number[]): LoadNumbers | null {
  const worked = daily.filter((load) => load > 0).length;
  if (daily.length < LOAD_TUNING.minHistoryDays || worked < LOAD_TUNING.minWorkedDays) return null;
  const chronic = decayingAverage(daily, LOAD_TUNING.chronicDays);
  const acute = decayingAverage(daily, LOAD_TUNING.acuteDays);
  return {
    chronic: Math.round(chronic),
    acute: Math.round(acute),
    balance: Math.round(chronic) - Math.round(acute),
    zone: zoneOf(acute, chronic),
  };
}
