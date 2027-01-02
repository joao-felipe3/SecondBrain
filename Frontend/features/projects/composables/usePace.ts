// Textos da página "Ritmo & Prazo" (dados de GET /projects/:id/pace; ver pace.util.ts no Backend).

export type PaceStatus = 'on_track' | 'tight' | 'late' | 'no_plan';

export interface PaceForecast {
  totalHours: number;
  doneHours: number;
  remainingHours: number;
  weeklyPlanned: number;
  /** Horas por semana que as revisões dos cartões da Academia ocupam. */
  reviewWeekly?: number;
  weeklyActual: number | null;
  deadline: string | null;
  finishAtPlannedPace: string | null;
  finishAtActualPace: string | null;
  slackWeeksPlanned: number | null;
  slackWeeksActual: number | null;
  requiredWeekly: number | null;
  status: PaceStatus;
  currentWave: { waveNumber: number; endDate: string; delayDays: number } | null;
}

export interface NextStepTask {
  id: string;
  name: string;
  hours: number;
  waveNumber?: number;
  blockedBy: Array<{ id: string; name: string }>;
}

export interface NextSteps {
  ready: NextStepTask[];
  blocked: NextStepTask[];
  cycleEdges: number;
}

export function formatDateBr(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** "2 semanas de folga" / "3,5 semanas de atraso" / "no limite do prazo" */
export function slackText(weeks: number | null | undefined): string {
  if (weeks === null || weeks === undefined) return 'sem prazo definido';
  const abs = Math.abs(weeks);
  if (abs < 0.5) return 'no limite do prazo';
  const unit = abs === 1 ? 'semana' : 'semanas';
  return weeks > 0 ? `${fmtNum(abs)} ${unit} de folga` : `${fmtNum(abs)} ${unit} de atraso`;
}

export function statusMeta(status: PaceStatus): { label: string; color: string; icon: string } {
  switch (status) {
    case 'on_track':
      return { label: 'No prazo', color: 'success', icon: 'mdi-check-decagram' };
    case 'tight':
      return { label: 'Apertado', color: 'warning', icon: 'mdi-timer-sand' };
    case 'late':
      return { label: 'Atrasado', color: 'error', icon: 'mdi-alert-octagon' };
    default:
      return { label: 'Sem previsão', color: 'grey', icon: 'mdi-help-circle-outline' };
  }
}

/** Frase principal: término previsto no ritmo que manda (real se existir, senão o planejado). */
export function forecastSentence(f: PaceForecast): string {
  if (f.status === 'no_plan') {
    if (f.totalHours === 0) return 'Gere a WBS para prever o término pelo trabalho que falta.';
    if (!f.deadline) return 'Defina o prazo no objetivo SMART para medir a folga.';
    return 'Defina as horas por semana no objetivo SMART para prever o término.';
  }
  const useActual = f.weeklyActual !== null && f.finishAtActualPace !== null;
  const pace = useActual ? f.weeklyActual! : f.weeklyPlanned;
  const finish = useActual ? f.finishAtActualPace : f.finishAtPlannedPace;
  const slack = useActual ? f.slackWeeksActual : f.slackWeeksPlanned;
  const which = useActual ? 'No seu ritmo real' : 'No ritmo planejado';
  // o ritmo real já é só o que andou no projeto; no planejado, as revisões saem das horas da semana
  const review =
    !useActual && f.reviewWeekly ? `, com ${fmtNum(f.reviewWeekly)}h delas em revisão de cartões` : '';
  return `${which} (${fmtNum(pace)}h/semana${review}) você termina em ${formatDateBr(finish)}: ${slackText(slack)}.`;
}

/** Situação da onda atual: atraso dela empurra todas as seguintes. */
export function currentWaveText(f: PaceForecast): string {
  const w = f.currentWave;
  if (!w) return '';
  if (w.delayDays > 0) {
    const dias = w.delayDays === 1 ? 'dia' : 'dias';
    return `A Onda ${w.waveNumber} deveria ter terminado há ${w.delayDays} ${dias}: cada dia em aberto empurra as ondas seguintes.`;
  }
  return `Onda atual: ${w.waveNumber}, termina em ${formatDateBr(w.endDate)}.`;
}

// ---------------------------------------------------------------------------
// Curva S: planejado × realizado (mesma base da previsão; ver buildPaceCurve no Backend)
// ---------------------------------------------------------------------------

export interface PaceCurvePoint {
  week: string;
  planned: number;
  actual: number;
}

export interface PaceCurve {
  points: PaceCurvePoint[];
  adherence: number | null;
  recentRatio: number | null;
}

/** "Nas últimas 4 semanas você fez 60% do ritmo planejado." */
export function curveSentence(curve: PaceCurve | null | undefined): string {
  if (!curve || curve.points.length === 0) {
    return 'Registre horas de progresso para comparar o planejado com o realizado.';
  }
  const last = curve.points[curve.points.length - 1]!;
  const total = `Desde o início: ${fmtNum(last.actual)}h feitas de ${fmtNum(last.planned)}h planejadas.`;
  if (curve.recentRatio === null) return total;
  const pct = Math.round(curve.recentRatio * 100);
  return `Nas últimas 4 semanas você fez ${pct}% do ritmo planejado. ${total}`;
}

/** Linhas do gráfico em coordenadas SVG (largura × altura), com o máximo das duas séries no topo */
export function curvePaths(
  points: PaceCurvePoint[],
  width: number,
  height: number,
): { planned: string; actual: string; max: number } {
  if (points.length === 0) return { planned: '', actual: '', max: 0 };
  const max = Math.max(1, ...points.flatMap((p) => [p.planned, p.actual]));
  const step = points.length > 1 ? width / (points.length - 1) : 0;
  const line = (key: 'planned' | 'actual') =>
    points
      .map((p, i) => {
        const x = points.length > 1 ? i * step : width / 2;
        const y = height - (p[key] / max) * height;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  return { planned: line('planned'), actual: line('actual'), max };
}
