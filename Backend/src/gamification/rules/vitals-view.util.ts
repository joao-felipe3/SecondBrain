// Regras puras do painel "Vitais do Herói" (Fase 14, itens 5 e 6): faixa, tendência e nome do efeito de cada barra.
import { addDays } from './game-days.util';
import type { Vital, VitalCause, VitalSource } from './vitals';

export const VITAL_TREND_DAYS = 7;
export const VITAL_REASONS_LIMIT = 5;

export type VitalLevel = 'ok' | 'low' | 'critical';

/** Abaixo de `low` e de `critical`. Energia segue os cortes do combate; Durabilidade, o da armadura avariada. */
export const VITAL_THRESHOLDS: Record<Vital, { low: number; critical: number }> = {
  hp: { low: 50, critical: 25 },
  energy: { low: 40, critical: 25 },
  sanity: { low: 50, critical: 25 },
  durability: { low: 60, critical: 40 },
};

export function vitalLevel(vital: Vital, value: number): VitalLevel {
  const { low, critical } = VITAL_THRESHOLDS[vital];
  if (value < critical) return 'critical';
  return value < low ? 'low' : 'ok';
}

export interface VitalEffect {
  kind: 'buff' | 'debuff';
  name: string;
  description: string;
}

/** Dá nome ao que a Energia já faz no combate (`energyDpsFactor` e o limiar de Fluxo): nada novo é aplicado aqui. */
export function energyEffect(energy: number): VitalEffect | null {
  if (energy >= 80) {
    return { kind: 'buff', name: 'Mente Límpida', description: '+10% de dano no foco.' };
  }
  if (energy >= 40) return null;
  const damage = energy < 25 ? 20 : 10;
  const delay = energy < 20 ? 6 : 4;
  return {
    kind: 'debuff',
    name: 'Névoa Mental',
    description: `−${damage}% de dano no foco, e o Fluxo demora ${delay} min a mais.`,
  };
}

export interface TrendPoint {
  day: string;
  value: number | null;
}

export const trendDays = (today: string): string[] =>
  Array.from({ length: VITAL_TREND_DAYS }, (_, i) => addDays(today, i - VITAL_TREND_DAYS + 1));

export interface VitalPoint {
  day: string;
  value: number;
}

/**
 * Valor no fim de cada dia, a partir dos registros em ordem. Dia parado repete o anterior. Antes do primeiro registro
 * que existe, o valor é desconhecido (`null`), a não ser que `previous` traga o último de antes da janela.
 */
export function trendFromPoints(
  points: readonly VitalPoint[],
  days: readonly string[],
  current: number,
  previous: number | null = null,
): TrendPoint[] {
  const last = days.length - 1;
  let value = previous;
  return days.map((day, i) => {
    for (const p of points) if (p.day === day) value = p.value;
    // hoje é sempre a leitura atual, mesmo sem registro
    return { day, value: i === last ? current : value };
  });
}

/** O livro-razão guarda só as diferenças: volta do valor atual, desfazendo o que veio depois de cada dia. */
export function trendFromDeltas(
  entries: ReadonlyArray<{ day: string; delta: number }>,
  days: readonly string[],
  current: number,
  max: number,
): TrendPoint[] {
  return days.map((day) => {
    const later = entries.filter((e) => e.day > day).reduce((sum, e) => sum + e.delta, 0);
    return { day, value: Math.min(max, Math.max(0, current - later)) };
  });
}

export interface VitalReason {
  at: string;
  /** Nulo quando o registro é uma nota do dia, e não uma soma ou perda (Durabilidade). */
  delta: number | null;
  label: string;
  source: VitalSource;
}

export const CAUSE_LABELS: Record<VitalCause, string> = {
  checkin: 'Check-in de energia',
  focus: 'Sessão de foco concluída',
  quest: 'Missão concluída',
  potion: 'Poção',
  interruption: 'Foco interrompido',
  distraction: 'Distração vista pelo Guardião',
  deadline: 'Prazo em fúria',
  retreat: 'Recuo ao Acampamento',
  'long-focus': 'Foco longo sem pausa',
  stress: 'Check-in de estresse',
  effort: 'Esforço da missão',
  rpe: 'Sua resposta sobre o esforço',
  recovery: 'Quest de Recuperação',
  break: 'Pausa respeitada',
};
