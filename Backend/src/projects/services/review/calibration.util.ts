/** Faixa PERT de horas totais que executores reais levam para uma meta parecida (otimista, provável, pessimista). */
export interface CalibrationEstimate {
  optimisticHours: number;
  likelyHours: number;
  pessimisticHours: number;
  basis: string;
}

/** Onde as horas planejadas caem em relação à faixa dos executores reais. */
export type CalibrationVerdict = 'below' | 'tight' | 'comfortable' | 'above';

export interface CalibrationReading {
  verdict: CalibrationVerdict;
  /** Prazo esperado do PERT: (O + 4L + P) / 6 */
  expectedHours: number;
  /** Desvio padrão do PERT: (P - O) / 6 */
  deviationHours: number;
  /** Horas que faltam (positivo) ou sobram (negativo) no plano para chegar ao esperado */
  gapHours: number;
}

const MAX_HOURS = 20_000;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Aceita só uma faixa completa de números positivos; reordena para otimista ≤ provável ≤ pessimista. Null se faltar dado. */
export function sanitizeEstimate(raw: unknown): CalibrationEstimate | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const values = [r.optimisticHours, r.likelyHours, r.pessimisticHours].map((v) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_HOURS ? round1(v) : NaN,
  );
  if (values.some(Number.isNaN)) return null;
  const [optimisticHours, likelyHours, pessimisticHours] = [...values].sort((a, b) => a - b) as [
    number,
    number,
    number,
  ];
  const basis = typeof r.basis === 'string' ? r.basis.trim().slice(0, 400) : '';
  return { optimisticHours, likelyHours, pessimisticHours, basis };
}

/** Compara as horas planejadas com a faixa real: abaixo do otimista, apertado, confortável ou acima do pessimista. */
export function readCalibration(
  plannedHours: number,
  estimate: CalibrationEstimate,
): CalibrationReading {
  const { optimisticHours: o, likelyHours: l, pessimisticHours: p } = estimate;
  const expectedHours = round1((o + 4 * l + p) / 6);
  const deviationHours = round1((p - o) / 6);
  const verdict: CalibrationVerdict =
    plannedHours < o
      ? 'below'
      : plannedHours < expectedHours
        ? 'tight'
        : plannedHours <= p
          ? 'comfortable'
          : 'above';
  return { verdict, expectedHours, deviationHours, gapHours: round1(expectedHours - plannedHours) };
}

/** A frase que a revisão do plano recebe: a faixa real e onde o plano cai. */
export function calibrationNote(plannedHours: number, estimate: CalibrationEstimate): string {
  const read = readCalibration(plannedHours, estimate);
  const where: Record<CalibrationVerdict, string> = {
    below: 'ABAIXO do tempo otimista: o plano parece otimista demais',
    tight: 'entre o otimista e o esperado: o plano está apertado',
    comfortable: 'entre o esperado e o pessimista: o plano tem folga',
    above: 'ACIMA do pessimista: o plano pode estar inflado',
  };
  return `Calibração por dados reais (pesquisa na web): executores levam de ${estimate.optimisticHours}h (otimista) a ${estimate.pessimisticHours}h (pessimista), típico ${estimate.likelyHours}h, esperado ${read.expectedHours}h. O plano soma ${plannedHours}h: ${where[read.verdict]}.`;
}
