// "Metas por Ano" (dados de GET /projects/:id/yearly-plan; ver yearly-plan.util.ts no Backend):
// objetivo de longo prazo → meta de cada ano → o que fazer neste ano.

export interface YearPlan {
  year: number;
  state: 'past' | 'current' | 'future';
  goal: string | null;
  plannedHours: number;
  doneHours: number;
  waveNumbers: number[];
  packages: Array<{ name: string; hours: number }>;
  milestones: Array<{ date: string; label: string }>;
}

/** Quantos pacotes listamos por ano (os que mais recebem horas) */
export const PACKAGES_SHOWN = 4;

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

export const formatHours = (h: number) => `${fmt(h)}h`;

/** "Ondas 3–11" / "Onda 4" / "sem ondas" */
export function wavesText(waveNumbers: number[]): string {
  if (waveNumbers.length === 0) return 'sem ondas';
  const first = waveNumbers[0]!;
  const last = waveNumbers[waveNumbers.length - 1]!;
  return first === last ? `Onda ${first}` : `Ondas ${first}–${last}`;
}

/** Horas do ano: o passado e o presente comparam feito × planejado; o futuro é só plano */
export function hoursText(y: Pick<YearPlan, 'state' | 'plannedHours' | 'doneHours'>): string {
  if (y.state === 'future') return `${formatHours(y.plannedHours)} planejadas`;
  return `${formatHours(y.doneHours)} feitas de ${formatHours(y.plannedHours)}`;
}

export function donePct(y: Pick<YearPlan, 'plannedHours' | 'doneHours'>): number {
  return y.plannedHours > 0 ? Math.min(100, Math.round((y.doneHours / y.plannedHours) * 100)) : 0;
}

export function stateLabel(state: YearPlan['state']): string {
  if (state === 'current') return 'Este ano';
  if (state === 'past') return 'Passado';
  return 'Plano';
}

export function formatDateBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Ano que precisa de atenção: sem meta escrita (do atual em diante) */
export function missingGoals(plan: YearPlan[]): number[] {
  return plan.filter((y) => y.state !== 'past' && !y.goal).map((y) => y.year);
}
