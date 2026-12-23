// Textos e contas da tela Evolução (dados de GET /evolution/time e /evolution/projects; ver Backend/src/evolution).
import type { WorkType } from '~/composables/utils/workType';
import { workTypeTitle } from '~/composables/utils/workType';
import { weekLabel } from '~/features/mirror/utils/load';
import type { PaceForecast } from '~/features/projects/composables/usePace';

export type EvolutionPeriod = 4 | 12 | 52;

export const PERIODS: ReadonlyArray<{ value: EvolutionPeriod; label: string }> = [
  { value: 4, label: '4 semanas' },
  { value: 12, label: '12 semanas' },
  { value: 52, label: '1 ano' },
];

export interface EvolutionWeek {
  from: string;
  to: string;
  quest: number;
  upkeep: number;
}

export interface EvolutionTotals {
  minutes: number;
  tasks: number;
  activeDays: number;
}

/** Tudo em minutos. Só semanas inteiras, de segunda a domingo. */
export interface EvolutionTimeView {
  period: EvolutionPeriod;
  weeks: EvolutionWeek[];
  until: string;
  usual: number | null;
  now: EvolutionTotals;
  before: EvolutionTotals | null;
  byProject: Array<{ id: string | null; name: string | null; minutes: number }>;
  byType: Array<{ type: WorkType | null; minutes: number }>;
}

export interface EvolutionProject {
  id: string;
  name: string;
  done: number;
  planned: number | null;
  forecast: PaceForecast;
}

export interface EvolutionProjectsView {
  projects: EvolutionProject[];
  unmeasured: Array<{ id: string; name: string }>;
}

/** Uma coluna do gráfico: uma semana, ou a média de quatro quando o período é longo. */
export interface TimePoint {
  label: string;
  title: string;
  quest: number;
  upkeep: number;
}

/** Uma espada: a lâmina mede o valor. */
export interface RankedRow {
  key: string;
  name: string;
  value: number;
  text: string;
  detail: string;
}

/** "5h04", ou "48 min" abaixo de uma hora. */
export function clock(minutes: number): string {
  const whole = Math.round(minutes);
  const [hours, rest] = [Math.floor(whole / 60), whole % 60];
  if (!hours) return `${rest} min`;
  return rest ? `${hours}h${String(rest).padStart(2, '0')}` : `${hours}h`;
}

export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** O que um gráfico tem a dizer: a frase, ou o que falta para haver uma. */
export interface Reading {
  finding: string;
  unknown: string;
}

export const decimal = (n: number): string => String(Math.round(n * 10) / 10).replace('.', ',');

const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
export const longDay = (day: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

const WEEKS_PER_BLOCK = 4;
/** Mais colunas do que isto não cabem com folga no celular. */
const MAX_WEEK_COLUMNS = 16;

interface Week {
  from: string;
  to: string;
}
export interface ChartBlock<T extends Week> {
  label: string;
  span: Week;
  weeks: T[];
}

/** Uma semana por coluna, ou blocos de quatro quando não caberiam. Os blocos contam a partir da semana mais recente. */
export function chartBlocks<T extends Week>(weeks: readonly T[]): ChartBlock<T>[] {
  const size = weeks.length > MAX_WEEK_COLUMNS ? WEEKS_PER_BLOCK : 1;
  const blocks: ChartBlock<T>[] = [];
  for (let end = weeks.length; end > 0; end -= size) {
    const block = weeks.slice(Math.max(0, end - size), end);
    const span = { from: block[0]!.from, to: block.at(-1)!.to };
    blocks.unshift({ label: shortDay(span.from), span, weeks: block });
  }
  return blocks;
}

/** As colunas do gráfico de tempo, da mais antiga para a mais nova. */
export const timePoints = (weeks: readonly EvolutionWeek[]): TimePoint[] =>
  chartBlocks(weeks).map(({ label, span, weeks: block }) => {
    const mean = (key: 'quest' | 'upkeep') =>
      Math.round(block.reduce((sum, week) => sum + week[key], 0) / block.length);
    return {
      label,
      title: `${block.length > 1 ? 'Média por semana' : 'Semana'} de ${weekLabel(span)}`,
      quest: mean('quest'),
      upkeep: mean('upkeep'),
    };
  });

const STEPS = [15, 30, 60, 120, 180, 240, 300, 600, 900, 1200, 1800, 2400];

/** Marcas redondas do eixo, do zero até cobrir o maior valor. No máximo cinco. */
export function timeTicks(max: number): number[] {
  const step = STEPS.find((s) => max / s <= 4) ?? Math.ceil(max / 4 / 600) * 600;
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

const inPeriod = (n: number) => (n === 52 ? 'no último ano' : `nas últimas ${n} semanas`);
const inBefore = (n: number) => (n === 52 ? 'no ano anterior' : `nas ${n} anteriores`);

/** A frase que responde "Quanto tempo estou dedicando?". */
export function timeFinding(view: EvolutionTimeView): string {
  const mean = clock(view.now.minutes / view.weeks.length);
  if (view.before) {
    const before = clock(view.before.minutes / view.period);
    return `Média de ${mean} por semana ${inPeriod(view.period)}. Eram ${before} ${inBefore(view.period)}.`;
  }
  const start = `Média de ${mean} por semana em ${plural(view.weeks.length, 'semana', 'semanas')}.`;
  return view.usual === null
    ? `${start} O seu normal aparece depois de 4 semanas.`
    : `${start} Ainda não há um período anterior completo para comparar.`;
}

/** Quantas linhas cabem antes de juntar o resto em "Outros". */
const MAX_ROWS = 6;

function rankedRows(parts: Array<{ key: string; name: string; minutes: number }>): RankedRow[] {
  const total = parts.reduce((sum, part) => sum + part.minutes, 0);
  const seen = parts.filter((part) => part.minutes > 0);
  const kept = seen.length > MAX_ROWS ? seen.slice(0, MAX_ROWS - 1) : seen;
  const rest = seen.slice(kept.length);
  if (rest.length) {
    const minutes = rest.reduce((sum, part) => sum + part.minutes, 0);
    kept.push({ key: 'rest', name: `Outros ${rest.length}`, minutes });
  }
  return kept.map(({ key, name, minutes }) => ({
    key,
    name,
    value: minutes,
    text: clock(minutes),
    detail: `${clock(minutes)}, ${Math.round((minutes / total) * 100)}% do período`,
  }));
}

export const projectRows = (view: EvolutionTimeView): RankedRow[] =>
  rankedRows(
    view.byProject.map(({ id, name, minutes }) => ({
      key: id ?? 'none',
      name: name ?? 'Sem projeto',
      minutes,
    })),
  );

export const typeRows = (view: EvolutionTimeView): RankedRow[] =>
  rankedRows(
    view.byType.map(({ type, minutes }) => ({
      key: type ?? 'none',
      name: workTypeTitle(type),
      minutes,
    })),
  );

/** A frase que responde "Para onde foi meu tempo?". */
export function whereFinding(rows: readonly RankedRow[]): string {
  const [first] = rows;
  if (!first) return '';
  const share = Math.round((first.value / rows.reduce((sum, row) => sum + row.value, 0)) * 100);
  return first.key === 'none'
    ? `O maior pedaço está em “${first.name}”: ${share}% das suas horas.`
    : `${first.name} ficou com ${share}% das suas horas.`;
}

export function flaskTip({ name, done, planned }: EvolutionProject): string {
  const lines = [name, `Feito: ${done}%`];
  if (planned !== null) lines.push(`Plano para hoje: ${planned}%`);
  return lines.join('\n');
}
