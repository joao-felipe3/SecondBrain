// "Equilíbrio da Jornada" (campo `balance` de GET /projects/:id/rtm-matrix; ver
// journey-balance.util.ts no Backend): a jornada está distribuída no tempo?

export type BalanceAlertKind = 'late_habit' | 'long_gap' | 'orphan_packages' | 'unscoped';

export interface BalanceAlert {
  kind: BalanceAlertKind;
  message: string;
  itemId?: string;
  packageIds?: string[];
  waveNumber?: number;
}

export interface JourneyItemBalance {
  id: string;
  timeline: Array<{ waveNumber: number; hours: number }>;
  firstWave: number | null;
  lastWave: number | null;
  plannedHours: number;
  doneHours: number;
  gaps: Array<{ from: number; to: number }>;
}

export interface JourneyBalance {
  currentWave: number | null;
  waveNumbers: number[];
  items: JourneyItemBalance[];
  alerts: BalanceAlert[];
  orphanPackages: Array<{ id: string; name: string; hours: number }>;
}

export interface BalanceCell {
  waveNumber: number;
  hours: number;
  /** 0 = sem trabalho; 1–3 = pouco, médio, muito (relativo ao maior valor da jornada) */
  level: 0 | 1 | 2 | 3;
  inGap: boolean;
  isCurrent: boolean;
}

export function alertMeta(kind: BalanceAlertKind): { icon: string; tone: 'warn' | 'info' } {
  switch (kind) {
    case 'late_habit':
      return { icon: '⏰', tone: 'warn' };
    case 'long_gap':
      return { icon: '🕳️', tone: 'warn' };
    case 'orphan_packages':
      return { icon: '📦', tone: 'info' };
    default:
      return { icon: '🧭', tone: 'info' };
  }
}

/** Maior volume de horas numa onda, entre todos os itens (escala das cores) */
export function maxWaveHours(balance: JourneyBalance): number {
  return Math.max(1, ...balance.items.flatMap((i) => i.timeline.map((t) => t.hours)));
}

/** Uma célula por onda do projeto: o início tardio e os buracos aparecem como células vazias */
export function stripCells(
  item: JourneyItemBalance,
  balance: JourneyBalance,
  max = maxWaveHours(balance),
): BalanceCell[] {
  const byWave = new Map(item.timeline.map((t) => [t.waveNumber, t.hours]));
  return balance.waveNumbers.map((n) => {
    const hours = byWave.get(n) ?? 0;
    const ratio = hours / max;
    const level = (hours <= 0 ? 0 : ratio > 0.66 ? 3 : ratio > 0.33 ? 2 : 1) as BalanceCell['level'];
    return {
      waveNumber: n,
      hours,
      level,
      inGap: item.gaps.some((g) => n >= g.from && n <= g.to),
      isCurrent: n === balance.currentWave,
    };
  });
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** "8 de 70h" */
export function hoursProgress(item: Pick<JourneyItemBalance, 'doneHours' | 'plannedHours'>): string {
  return `${fmt(item.doneHours)} de ${fmt(item.plannedHours)}h`;
}

/** Quando o item recebe trabalho: "Ondas 1–9", "Onda 8", "sem onda" */
export function waveSpan(item: Pick<JourneyItemBalance, 'firstWave' | 'lastWave'>): string {
  if (item.firstWave === null) return 'sem onda';
  if (item.firstWave === item.lastWave) return `Onda ${item.firstWave}`;
  return `Ondas ${item.firstWave}–${item.lastWave}`;
}
