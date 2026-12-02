// Layout da linha do tempo de ondas: detalhe perto do horizonte, resumo por trimestre longe dele.
//
// - Linha ativa: até 3 ondas com datas, status e horas (como antes).
// - Logo depois: uma linha compacta com as próximas 5 ondas.
// - O resto vira faixas recolhidas ("3º tri 2027 · Ondas 9–11 · 78h"): por trimestre até o fim do ano
//   e um ano por faixa daí em diante. Abrem ao clicar. Ondas concluídas antes da linha ativa viram uma
//   faixa só.
// Quando o que sobra cabe em uma linha (≤ 5 ondas), fica em linha compacta, sem faixa.

export interface LayoutWave {
  _id: string;
  waveNumber: number;
  startDate: string;
  taskIds: string[];
  slices?: { hours: number }[];
}

export interface LayoutEntry<W extends LayoutWave> {
  wave: W;
  index: number;
}

export interface LayoutRow<W extends LayoutWave> {
  kind: 'row';
  id: string;
  compact: boolean;
  waves: LayoutEntry<W>[];
  /** Linha que pertence a uma faixa aberta (recuada sob ela) */
  inBand?: boolean;
}

export interface LayoutBand {
  kind: 'band';
  id: string;
  /** "1º tri 2027" ou "Concluídas" */
  title: string;
  /** "Ondas 9–14 · 6 ondas · 160h" */
  subtitle: string;
  expanded: boolean;
  waveCount: number;
}

export type LayoutItem<W extends LayoutWave> = LayoutRow<W> | LayoutBand;

export const ACTIVE_LINE_WAVE_COUNT = 3;
export const COMPACT_LINE_WAVE_COUNT = 5;

const waveHours = (wave: LayoutWave) => (wave.slices || []).reduce((sum, s) => sum + (s.hours || 0), 0);

function compactRows<W extends LayoutWave>(
  items: LayoutEntry<W>[],
  prefix: string,
  inBand = false,
): LayoutRow<W>[] {
  const rows: LayoutRow<W>[] = [];
  for (let offset = 0; offset < items.length; offset += COMPACT_LINE_WAVE_COUNT) {
    rows.push({
      kind: 'row',
      id: `${prefix}-${offset}`,
      compact: true,
      waves: items.slice(offset, offset + COMPACT_LINE_WAVE_COUNT),
      ...(inBand ? { inBand } : {}),
    });
  }
  return rows;
}

function bandSubtitle<W extends LayoutWave>(items: LayoutEntry<W>[]): string {
  const first = items[0]!.wave.waveNumber;
  const last = items[items.length - 1]!.wave.waveNumber;
  const range = first === last ? `Onda ${first}` : `Ondas ${first}–${last}`;
  const hasSlices = items.some((e) => e.wave.slices?.length);
  const work = hasSlices
    ? `${Math.round(items.reduce((sum, e) => sum + waveHours(e.wave), 0))}h`
    : `${items.reduce((sum, e) => sum + e.wave.taskIds.length, 0)} tarefas`;
  return `${range} · ${items.length} ${items.length === 1 ? 'onda' : 'ondas'} · ${work}`;
}

function quarterKey(dateIso: string): { key: string; title: string } {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) return { key: 'sem-data', title: 'Sem data' };
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  return { key: `${date.getFullYear()}-q${quarter}`, title: `${quarter}º tri ${date.getFullYear()}` };
}

function yearKey(dateIso: string): { key: string; title: string } {
  const year = new Date(dateIso).getFullYear();
  return { key: `${year}`, title: `${year}` };
}

function pushBand<W extends LayoutWave>(
  out: LayoutItem<W>[],
  id: string,
  title: string,
  items: LayoutEntry<W>[],
  expanded: ReadonlySet<string>,
) {
  const isOpen = expanded.has(id);
  out.push({
    kind: 'band',
    id,
    title,
    subtitle: bandSubtitle(items),
    expanded: isOpen,
    waveCount: items.length,
  });
  if (isOpen) out.push(...compactRows(items, id, true));
}

/** Ondas antes da linha ativa (já concluídas): linha compacta se couber, senão uma faixa. */
function layoutBefore<W extends LayoutWave>(
  items: LayoutEntry<W>[],
  expanded: ReadonlySet<string>,
): LayoutItem<W>[] {
  if (items.length === 0) return [];
  if (items.length <= COMPACT_LINE_WAVE_COUNT) return compactRows(items, 'before');
  const out: LayoutItem<W>[] = [];
  pushBand(out, 'band-before', 'Concluídas', items, expanded);
  return out;
}

/** Ondas depois da linha ativa: as 5 próximas em linha; o resto por trimestre. */
function layoutAfter<W extends LayoutWave>(
  items: LayoutEntry<W>[],
  expanded: ReadonlySet<string>,
): LayoutItem<W>[] {
  // Até 2 linhas compactas (a próxima + uma), agrupar não economiza nada: fica como está
  if (items.length <= COMPACT_LINE_WAVE_COUNT * 2) return compactRows(items, 'after');

  const out: LayoutItem<W>[] = compactRows(items.slice(0, COMPACT_LINE_WAVE_COUNT), 'after');
  const distant = items.slice(COMPACT_LINE_WAVE_COUNT);
  // Trimestres até o fim do ano da primeira onda distante; depois, um ano inteiro por faixa
  // (quanto mais longe, mais resumido; um ano nunca aparece metade em trimestres, metade inteiro)
  const firstStart = new Date(distant[0]!.wave.startDate);
  const quarterCutoff = Number.isNaN(firstStart.getTime())
    ? Number.POSITIVE_INFINITY
    : new Date(firstStart.getFullYear() + 1, 0, 1).getTime();
  const groups = new Map<string, { title: string; items: LayoutEntry<W>[] }>();
  for (const entry of distant) {
    const start = new Date(entry.wave.startDate).getTime();
    const { key, title } =
      start >= quarterCutoff ? yearKey(entry.wave.startDate) : quarterKey(entry.wave.startDate);
    const group = groups.get(key) ?? { title, items: [] };
    group.items.push(entry);
    groups.set(key, group);
  }
  for (const [key, group] of groups) pushBand(out, `band-${key}`, group.title, group.items, expanded);
  return out;
}

export function buildWaveTimeline<W extends LayoutWave>(
  waves: W[],
  activeLineStart: number,
  expanded: ReadonlySet<string> = new Set(),
): LayoutItem<W>[] {
  const entries = waves.map((wave, index) => ({ wave, index }));
  if (activeLineStart < 0) return layoutAfter(entries, expanded);

  const lineEnd = Math.min(activeLineStart + ACTIVE_LINE_WAVE_COUNT, entries.length);
  return [
    ...layoutBefore(entries.slice(0, activeLineStart), expanded),
    {
      kind: 'row',
      id: 'active-line',
      compact: false,
      waves: entries.slice(activeLineStart, lineEnd),
    },
    ...layoutAfter(entries.slice(lineEnd), expanded),
  ];
}
