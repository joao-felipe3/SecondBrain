// Retrato inicial (Fase 15B, Fatia 5, item 27): o que o app já observou, sem as respostas da pessoa. Regras puras.
import { periodOfMinute } from '../../gamification/rules/effort.util';

/** Números provisórios, à espera do uso real (ver FASE-15B-PENDENCIAS.md). */
export const PORTRAIT_TUNING = {
  windowDays: 60,
  /** Minutos de foco para dizer em que parte do dia a pessoa rende. */
  minFocusMinutes: 300,
  /** Parte do foco que precisa cair no mesmo bloco de 6 h. */
  minShare: 0.4,
  minRatings: 5,
} as const;

export interface FocusSample {
  minutes: number;
  /** Minutos desde a meia-noite local. */
  atMinute: number;
  quality: number | null;
}

export interface FocusPortrait {
  bestPeriod: { period: number; share: number } | null;
  quality: { average: number; count: number } | null;
}

export function focusPortrait(samples: readonly FocusSample[]): FocusPortrait {
  const byPeriod = [0, 0, 0, 0];
  for (const { minutes, atMinute } of samples) byPeriod[periodOfMinute(atMinute)] += minutes;
  const total = byPeriod.reduce((sum, minutes) => sum + minutes, 0);
  const top = Math.max(...byPeriod);
  const share = total ? top / total : 0;
  const enough = total >= PORTRAIT_TUNING.minFocusMinutes && share >= PORTRAIT_TUNING.minShare;
  const ratings = samples.flatMap(({ quality }) => quality ?? []);
  const average = ratings.reduce((sum, n) => sum + n, 0) / Math.max(1, ratings.length);
  return {
    bestPeriod: enough ? { period: byPeriod.indexOf(top), share: Math.round(share * 100) / 100 } : null,
    quality:
      ratings.length >= PORTRAIT_TUNING.minRatings
        ? { average: Math.round(average * 10) / 10, count: ratings.length }
        : null,
  };
}
