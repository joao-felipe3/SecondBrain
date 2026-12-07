// Calibração PERT por dados reais: quanto tempo executores reais levam para uma meta parecida, comparado às horas do
// plano. Dados de POST /projects/:id/calibration (ver calibration.service.ts no Backend).
import type { PlanResearchView } from '~/features/projects/composables/usePlanResearch';

export type CalibrationVerdict = 'below' | 'tight' | 'comfortable' | 'above';

export interface CalibrationView extends PlanResearchView {
  estimate: {
    optimisticHours: number;
    likelyHours: number;
    pessimisticHours: number;
    basis: string;
  };
  plannedHours: number;
  verdict: CalibrationVerdict;
  expectedHours: number;
  deviationHours: number;
  /** Horas que faltam (positivo) ou sobram (negativo) para chegar ao esperado */
  gapHours: number;
}

const VERDICT_TEXT: Record<CalibrationVerdict, string> = {
  below: 'O plano está abaixo do tempo otimista de quem conseguiu: provavelmente é otimista demais.',
  tight: 'O plano cabe no cenário otimista, mas fica abaixo do tempo esperado: está apertado.',
  comfortable: 'O plano está entre o tempo esperado e o pessimista: tem folga realista.',
  above: 'O plano passa do tempo pessimista de quem conseguiu: pode estar inflado.',
};

export function verdictText(verdict: CalibrationVerdict): string {
  return VERDICT_TEXT[verdict];
}

/** Cor do veredito: vermelho quando o plano é irreal, verde quando tem folga. */
export function verdictTone(verdict: CalibrationVerdict): 'bad' | 'warn' | 'good' {
  if (verdict === 'below') return 'bad';
  if (verdict === 'tight' || verdict === 'above') return 'warn';
  return 'good';
}

/** "+43h" ou "-12h" para a diferença entre o esperado e o plano. */
export function gapText(gapHours: number): string {
  if (Math.abs(gapHours) < 0.5) return 'igual ao esperado';
  const rounded = Math.round(Math.abs(gapHours));
  return gapHours > 0 ? `faltam cerca de ${rounded}h` : `sobram cerca de ${rounded}h`;
}

/** Posição (0 a 100) de cada marca na barra, que vai do menor ao maior valor com uma margem. */
export function barPositions(view: CalibrationView): {
  start: number;
  end: number;
  expected: number;
  planned: number;
} {
  const { optimisticHours: o, pessimisticHours: p } = view.estimate;
  const lo = Math.min(o, view.plannedHours) * 0.8;
  const hi = Math.max(p, view.plannedHours) * 1.1;
  const at = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100));
  return { start: at(o), end: at(p), expected: at(view.expectedHours), planned: at(view.plannedHours) };
}
