// Textos e contas da aba Tarefas (dados de GET /evolution/tasks; ver Backend/src/evolution/rules/tasks.util.ts).
import {
  chartBlocks,
  clock,
  decimal,
  plural,
  type EvolutionPeriod,
  type RankedRow,
  type Reading,
} from '~/features/evolution/utils/evolution';
import { BOTTLENECK_LABELS, WAY_LABELS } from '~/features/mirror/utils/debrief';
import { weekLabel } from '~/features/mirror/utils/load';

/** Minutos previstos e registrados das tarefas terminadas. `close`: as que ficaram a até 25% do previsto. */
export interface EstimateTotals {
  tasks: number;
  close: number;
  planned: number;
  actual: number;
}

export interface EvolutionTasksView {
  period: EvolutionPeriod;
  until: string;
  needs: { minEstimates: number; minAnswers: number };
  estimates: {
    weeks: Array<EstimateTotals & { from: string; to: string }>;
    now: EstimateTotals;
    before: EstimateTotals | null;
  };
  stuck: Array<{ id: string; count: number }>;
  helped: Array<{ id: string; count: number }>;
}

/** Um ponto do gráfico. `ratio`: quantas vezes o previsto; `null` quando nada terminou naquelas semanas. */
export interface EstimatePoint {
  label: string;
  title: string;
  tasks: number;
  planned: number;
  actual: number;
  ratio: number | null;
}

const ratioOf = ({ planned, actual }: Pick<EstimateTotals, 'planned' | 'actual'>) => actual / planned;
export const timesText = (ratio: number): string => `${decimal(ratio)}×`;

export const estimatePoints = ({ estimates }: EvolutionTasksView): EstimatePoint[] =>
  chartBlocks(estimates.weeks).map(({ label, span, weeks }) => {
    const sum = (key: 'tasks' | 'planned' | 'actual') =>
      weeks.reduce((total, week) => total + week[key], 0);
    const [tasks, planned, actual] = [sum('tasks'), sum('planned'), sum('actual')];
    return {
      label,
      title: `${weeks.length > 1 ? 'De' : 'Semana de'} ${weekLabel(span)}`,
      tasks,
      planned,
      actual,
      ratio: tasks ? ratioOf({ planned, actual }) : null,
    };
  });

export const estimateTip = ({ title, tasks, planned, actual, ratio }: EstimatePoint): string =>
  [
    title,
    `Levou ${timesText(ratio!)} o previsto`,
    `Previsto: ${clock(planned)}. Real: ${clock(actual)}`,
    plural(tasks, 'tarefa', 'tarefas'),
  ].join('\n');

/** Marcas do eixo, do zero até cobrir o maior valor. O previsto (1×) fica no meio quando os desvios são pequenos. */
export function ratioTicks(max: number): number[] {
  const step = [0.5, 1, 2, 5].find((s) => max / s <= 4) ?? Math.ceil(max / 4);
  const count = Math.max(Math.ceil(2 / step), Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

const enough = ({ needs }: EvolutionTasksView, totals: EstimateTotals | null) =>
  totals && totals.tasks >= needs.minEstimates ? totals : null;

export function estimateReading(view: EvolutionTasksView): Reading {
  const { now, before } = view.estimates;
  if (!enough(view, now)) {
    const seen = now.tasks
      ? `Você terminou ${plural(now.tasks, 'tarefa', 'tarefas')} com previsão e tempo registrado.`
      : 'Nenhuma tarefa terminada com previsão e tempo registrado neste período.';
    return { finding: '', unknown: `${seen} Com ${view.needs.minEstimates}, o gráfico aparece.` };
  }
  const times = decimal(ratioOf(now));
  const start = `Somadas, suas tarefas levaram ${times === '1' ? '' : `${times}× `}o tempo previsto.`;
  const past = enough(view, before);
  const when = view.period === 52 ? 'No ano anterior' : `Nas ${view.period} semanas anteriores`;
  const end = past ? ` ${when}, ${timesText(ratioOf(past))}.` : '';
  return { finding: start + end, unknown: '' };
}

/** A soma sozinha esconde um erro para mais e outro para menos; esta frase não. */
export function closeText(view: EvolutionTasksView): string {
  const share = ({ close, tasks }: EstimateTotals) => `${Math.round((close / tasks) * 100)}%`;
  const { now, before } = view.estimates;
  const past = enough(view, before);
  const end = past ? ` Antes: ${share(past)}.` : '';
  return `${now.close} de ${now.tasks} tarefas (${share(now)}) ficaram perto do previsto, até 25% a mais ou a menos.${end}`;
}

const answerRows = (
  answers: EvolutionTasksView['stuck'],
  labels: Readonly<Record<string, string>>,
): RankedRow[] => {
  const total = answers.reduce((sum, { count }) => sum + count, 0);
  return answers.map(({ id, count }) => ({
    key: id,
    name: labels[id] ?? id,
    value: count,
    text: plural(count, 'vez', 'vezes'),
    detail: `${count} de ${plural(total, 'resposta', 'respostas')}`,
  }));
};
export const stuckRows = ({ stuck }: EvolutionTasksView) => answerRows(stuck, BOTTLENECK_LABELS);
export const helpedRows = ({ helped }: EvolutionTasksView) => answerRows(helped, WAY_LABELS);

/** `lead`: o começo da frase, antes da resposta mais comum. */
export function answerReading(rows: readonly RankedRow[], need: number, lead: string): Reading {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (total < need) {
    const seen = total
      ? `Você respondeu isto em ${plural(total, 'conversa', 'conversas')}.`
      : 'Você ainda não respondeu isto neste período.';
    return { finding: '', unknown: `${seen} Com ${need} respostas, o gráfico aparece.` };
  }
  return { finding: `${lead}: “${rows[0]!.name}”, ${rows[0]!.detail}.`, unknown: '' };
}
