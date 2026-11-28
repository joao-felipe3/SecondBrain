/**
 * Viabilidade do objetivo SMART: compara o esforço que a meta EXIGE (estimado pela IA) com a
 * capacidade que o prazo pedido OFERECE (semanas × horas semanais). Tudo determinístico.
 */

/** Tolerância: até 15% acima da capacidade ainda é considerado cabível (folga de estimativa). */
export const FEASIBILITY_TOLERANCE = 1.15;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface EffortEstimate {
  minHours: number;
  likelyHours: number;
  maxHours: number;
  /** Referência usada na estimativa (ex.: "FSI: ~2.200h para fluência profissional em chinês") */
  basis: string;
}

export interface FeasibilityInput {
  effort: EffortEstimate;
  weeklyHours: number;
  /** Prazo que o usuário pediu; sem ele, a capacidade não tem limite e o prazo vira o realista */
  requestedDeadline?: Date | null;
  now?: Date;
}

export interface FeasibilityResult {
  feasible: boolean;
  /** Horas que cabem até o prazo pedido (0 sem prazo pedido) */
  capacityHours: number;
  /** Semanas até o prazo pedido (0 sem prazo pedido) */
  weeksAvailable: number;
  /** Semanas necessárias para o esforço provável no ritmo semanal informado */
  requiredWeeks: number;
  /** Prazo final adotado: o pedido, se cabe; senão o realista (fim do mês em que o esforço termina) */
  deadline: Date;
  /** Prazo realista pelo esforço, independente do pedido */
  realisticDeadline: Date;
  /** Horas semanais que seriam necessárias para cumprir o prazo pedido (0 sem prazo pedido) */
  requiredWeeklyHours: number;
  /** Fração do esforço que cabe até o prazo pedido (0..1) */
  coverageAtRequested: number;
}

const roundToHalf = (value: number) => Math.ceil(value * 2) / 2;

function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 12, 0, 0);
}

export function weeksBetween(from: Date, to: Date): number {
  const days = Math.ceil((to.getTime() - from.getTime()) / MS_PER_DAY);
  return Math.max(0, Math.ceil(days / 7));
}

export function assessFeasibility(input: FeasibilityInput): FeasibilityResult {
  const now = input.now ?? new Date();
  const weekly = Math.max(0.5, Number(input.weeklyHours) || 0);
  const likely = Math.max(1, Number(input.effort.likelyHours) || 0);

  const requiredWeeks = Math.ceil(likely / weekly);
  const realisticDeadline = endOfMonth(new Date(now.getTime() + requiredWeeks * 7 * MS_PER_DAY));

  const requested =
    input.requestedDeadline && !Number.isNaN(input.requestedDeadline.getTime())
      ? input.requestedDeadline
      : null;

  if (!requested) {
    return {
      feasible: true,
      capacityHours: 0,
      weeksAvailable: 0,
      requiredWeeks,
      deadline: realisticDeadline,
      realisticDeadline,
      requiredWeeklyHours: 0,
      coverageAtRequested: 0,
    };
  }

  const weeksAvailable = Math.max(1, weeksBetween(now, requested));
  const capacityHours = Math.round(weeksAvailable * weekly * 10) / 10;
  const feasible = likely <= capacityHours * FEASIBILITY_TOLERANCE;

  return {
    feasible,
    capacityHours,
    weeksAvailable,
    requiredWeeks,
    deadline: feasible ? requested : realisticDeadline,
    realisticDeadline,
    requiredWeeklyHours: roundToHalf(likely / weeksAvailable),
    coverageAtRequested: Math.min(1, capacityHours / likely),
  };
}

/** Normaliza a estimativa vinda da IA: números positivos e min ≤ provável ≤ max. */
export function normalizeEffortEstimate(raw: unknown): EffortEstimate | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const likely = Number(value.likelyHours);
  if (!Number.isFinite(likely) || likely <= 0) return null;

  const min = Number(value.minHours);
  const max = Number(value.maxHours);
  const minHours = Number.isFinite(min) && min > 0 ? Math.min(min, likely) : likely;
  const maxHours = Number.isFinite(max) && max > 0 ? Math.max(max, likely) : likely;

  return {
    minHours: Math.round(minHours),
    likelyHours: Math.round(likely),
    maxHours: Math.round(maxHours),
    basis: typeof value.basis === 'string' ? value.basis.trim() : '',
  };
}

/** Data em pt-BR por extenso curto, ex.: "31/12/2027". */
export function formatDateBr(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}/${date.getFullYear()}`;
}
