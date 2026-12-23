// Semana leve (Fase 15B, item 22): quando sugerir e quanto o plano encolhe. Regras puras.
import { LOAD_TUNING, loadNumbers } from './load.util';

/** Números provisórios, à espera do uso real (ver FASE-15B-PENDENCIAS.md). */
export const LIGHT_WEEK_TUNING = {
  days: 7,
  /** Quanto da capacidade do Plano do dia continua valendo. */
  factor: 0.7,
  /** Semanas seguidas acima do costume (`LOAD_TUNING.high`). */
  heavyWeeks: 3,
} as const;

/** `excess`: a carga recente está bem acima do costume. `streak`: três semanas pesadas seguidas. */
export type LightWeekReason = 'excess' | 'streak';

/** `daily`: a carga de cada dia, do primeiro com trabalho até ontem. `null` quando não há o que sugerir. */
export function lightWeekReason(daily: readonly number[]): LightWeekReason | null {
  const now = loadNumbers(daily);
  if (!now) return null;
  if (now.zone === 'excess') return 'excess';
  // o costume é o de antes das três semanas: com elas dentro, a própria sequência o puxaria para cima
  const start = daily.length - LIGHT_WEEK_TUNING.heavyWeeks * 7;
  const before = loadNumbers(daily.slice(0, Math.max(0, start)));
  if (!before?.chronic) return null;
  for (let from = start; from < daily.length; from += 7) {
    const perDay = daily.slice(from, from + 7).reduce((sum, load) => sum + load, 0) / 7;
    if (perDay < before.chronic * LOAD_TUNING.high) return null;
  }
  return 'streak';
}

/** O período aceito, com os dois extremos incluídos. */
export interface LightWeekPeriod {
  from: string;
  to: string;
  factor: number;
}

/**
 * Multiplicador da capacidade num dia da semana leve, junto do modo do dia. Survival e semana leve não se somam: vale o
 * menor. O Berserk aceito continua aumentando, a partir da capacidade já reduzida.
 */
export const lightWeekFactor = (dayFactor: number, period: LightWeekPeriod): number =>
  dayFactor > 1 ? dayFactor * period.factor : Math.min(dayFactor, period.factor);

export const inLightWeek = (period: LightWeekPeriod | null | undefined, day: string): boolean =>
  !!period && day >= period.from && day <= period.to;
