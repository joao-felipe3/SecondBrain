/**
 * "Espalhar pelas próximas ondas": corrige um hábito que começa tarde (ou um item com buracos longos)
 * distribuindo o trabalho dele, de forma regular, a partir da próxima onda.
 *
 * Garantias:
 * - só mexe em fatias ainda NÃO detalhadas de ondas futuras (a onda atual, as concluídas e tudo que
 *   já virou tarefa ficam como estão);
 * - as datas das ondas não mudam e a carga de cada onda é mantida aproximadamente;
 * - a ordem das outras frentes é preservada (elas só deslizam um pouco para abrir espaço);
 * - fatias grandes podem ser divididas (mín. 4h) para o item aparecer com frequência.
 * Funções puras, sem banco.
 */

import { roundToHalf } from './wave-slicing.util';

/** Menor pedaço ao dividir uma fatia */
export const SPREAD_MIN_PIECE_HOURS = 4;
/** O item passa a aparecer pelo menos uma vez a cada tantas ondas (quando as horas permitem) */
export const SPREAD_EVERY_WAVES = 4;

export interface SpreadSlice {
  /** ausente nas fatias novas (resultado de divisão) */
  id?: string;
  wbsNodeId: string;
  wbsPath: string;
  packageName: string;
  sliceIndex: number;
  sliceCount: number;
  goal: string;
  hours: number;
  status: 'planned' | 'detailed';
  taskIds: string[];
}

export interface SpreadWave {
  waveNumber: number;
  status: 'planned' | 'active' | 'completed';
  slices: SpreadSlice[];
}

export interface SpreadSummary {
  changed: boolean;
  /** por que nada mudou */
  reason?: string;
  firstWaveBefore: number | null;
  firstWaveAfter: number | null;
  /** maior número de ondas seguidas sem o item, entre a primeira e a última onda dele */
  longestGapBefore: number;
  longestGapAfter: number;
  /** ondas cujo conteúdo muda */
  wavesAffected: number;
  /** pedaços novos criados pela divisão de fatias */
  newPieces: number;
  /** maior onda (horas) entre as afetadas, antes e depois */
  maxWaveHoursBefore: number;
  maxWaveHoursAfter: number;
}

export interface SpreadResult {
  /** todas as ondas, na ordem, com as fatias reorganizadas */
  waves: SpreadWave[];
  /** números das ondas que mudaram */
  affected: number[];
  summary: SpreadSummary;
}

const hoursOf = (slices: SpreadSlice[]) => slices.reduce((s, x) => s + (Number(x.hours) || 0), 0);

function itemStats(waves: SpreadWave[], ids: Set<string>) {
  const numbers = waves.map((w) => w.waveNumber);
  const withWork = new Set(
    waves.filter((w) => w.slices.some((s) => ids.has(s.wbsNodeId))).map((w) => w.waveNumber),
  );
  if (withWork.size === 0) return { first: null as number | null, longestGap: 0 };
  const first = Math.min(...withWork);
  const last = Math.max(...withWork);
  let run = 0;
  let longest = 0;
  for (const n of numbers.filter((x) => x >= first && x <= last)) {
    if (withWork.has(n)) run = 0;
    else longest = Math.max(longest, ++run);
  }
  return { first, longestGap: longest };
}

/** Divide as maiores fatias ao meio até ter `count` pedaços (respeitando o mínimo). */
function splitPieces(slices: SpreadSlice[], count: number): SpreadSlice[] {
  const pieces = slices.map((s) => ({ ...s }));
  while (pieces.length < count) {
    let largest = -1;
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].hours >= SPREAD_MIN_PIECE_HOURS * 2) {
        if (largest < 0 || pieces[i].hours > pieces[largest].hours) largest = i;
      }
    }
    if (largest < 0) break;
    const original = pieces[largest];
    const firstHours = roundToHalf(original.hours / 2);
    pieces.splice(
      largest,
      1,
      { ...original, hours: firstHours },
      { ...original, id: undefined, hours: original.hours - firstHours, taskIds: [] },
    );
  }
  return pieces;
}

export function spreadPackagesAcrossWaves(input: {
  waves: SpreadWave[];
  packageIds: string[];
}): SpreadResult {
  const waves = [...input.waves]
    .sort((a, b) => a.waveNumber - b.waveNumber)
    .map((w) => ({ ...w, slices: w.slices.map((s) => ({ ...s })) }));
  const ids = new Set(input.packageIds.map(String));
  const before = itemStats(waves, ids);

  const unchanged = (reason: string): SpreadResult => ({
    waves,
    affected: [],
    summary: {
      changed: false,
      reason,
      firstWaveBefore: before.first,
      firstWaveAfter: before.first,
      longestGapBefore: before.longestGap,
      longestGapAfter: before.longestGap,
      wavesAffected: 0,
      newPieces: 0,
      maxWaveHoursBefore: 0,
      maxWaveHoursAfter: 0,
    },
  });

  const current =
    waves.find((w) => w.status === 'active') ?? waves.find((w) => w.status !== 'completed');
  if (!current) return unchanged('Não há onda em andamento nem futura para reorganizar.');

  // Ondas que podem ser reorganizadas: futuras e ainda não iniciadas
  const editable = waves.filter((w) => w.waveNumber > current.waveNumber && w.status === 'planned');
  const movable = (s: SpreadSlice) => s.status === 'planned';
  const mine: SpreadSlice[] = [];
  const others: SpreadSlice[] = [];
  for (const w of editable) {
    for (const s of w.slices.filter(movable)) (ids.has(s.wbsNodeId) ? mine : others).push(s);
  }
  if (mine.length === 0) {
    return unchanged(
      'O trabalho deste item já foi detalhado ou não está em ondas futuras: não há o que mover.',
    );
  }

  // Intervalo: da próxima onda até a última onda onde o item está hoje
  let lastIndex = 0;
  editable.forEach((w, i) => {
    if (w.slices.some((s) => movable(s) && ids.has(s.wbsNodeId))) lastIndex = i;
  });
  const range = lastIndex + 1;
  const totalMine = hoursOf(mine);
  const wanted = Math.ceil(range / SPREAD_EVERY_WAVES);
  const possible = Math.max(1, Math.floor(totalMine / SPREAD_MIN_PIECE_HOURS));
  const pieces = splitPieces(mine, Math.max(mine.length, Math.min(wanted, possible, range)));
  const newPieces = pieces.length - mine.length;

  // Carga atual de cada onda editável (o que será redistribuído)
  const capacity = editable.map((w) => hoursOf(w.slices.filter(movable)));
  const placed: SpreadSlice[][] = editable.map(() => []);
  pieces.forEach((piece, k) => {
    placed[Math.floor((k * range) / pieces.length)].push(piece);
  });

  // As outras frentes preenchem o espaço restante, na mesma ordem de antes
  let next = 0;
  editable.forEach((_, i) => {
    const isLast = i === editable.length - 1;
    let load = hoursOf(placed[i]);
    while (next < others.length && (isLast || load + others[next].hours / 2 <= capacity[i])) {
      placed[i].push(others[next]);
      load += others[next].hours;
      next++;
    }
  });

  const affected: number[] = [];
  const beforeLoads: number[] = [];
  const afterLoads: number[] = [];
  const key = (s: SpreadSlice) => `${s.id ?? 'novo'}:${s.hours}`;
  editable.forEach((w, i) => {
    const locked = w.slices.filter((s) => !movable(s));
    const nextSlices = [...locked, ...placed[i]];
    const same =
      nextSlices.length === w.slices.length &&
      nextSlices.map(key).sort().join('|') === w.slices.map(key).sort().join('|');
    if (!same) {
      affected.push(w.waveNumber);
      beforeLoads.push(hoursOf(w.slices));
      afterLoads.push(hoursOf(nextSlices));
      w.slices = nextSlices;
    }
  });
  if (affected.length === 0) return unchanged('Este item já está bem distribuído nas próximas ondas.');

  if (newPieces > 0) renumber(waves, affected, ids);

  const after = itemStats(waves, ids);
  return {
    waves,
    affected,
    summary: {
      changed: true,
      firstWaveBefore: before.first,
      firstWaveAfter: after.first,
      longestGapBefore: before.longestGap,
      longestGapAfter: after.longestGap,
      wavesAffected: affected.length,
      newPieces,
      maxWaveHoursBefore: roundToHalf(Math.max(0, ...beforeLoads)),
      maxWaveHoursAfter: roundToHalf(Math.max(0, ...afterLoads)),
    },
  };
}

/** Após dividir fatias, refaz "parte n de m" dos pacotes divididos, na ordem das ondas. */
function renumber(waves: SpreadWave[], affected: number[], ids: Set<string>): void {
  const byPackage = new Map<string, Array<{ wave: number; slice: SpreadSlice }>>();
  for (const w of waves) {
    for (const s of w.slices) {
      if (!ids.has(s.wbsNodeId)) continue;
      const list = byPackage.get(s.wbsNodeId) ?? [];
      list.push({ wave: w.waveNumber, slice: s });
      byPackage.set(s.wbsNodeId, list);
    }
  }
  for (const list of byPackage.values()) {
    list.sort((a, b) => a.wave - b.wave || a.slice.sliceIndex - b.slice.sliceIndex);
    list.forEach((entry, i) => {
      // índices mudam também em ondas não afetadas: marcamos para salvar
      if (entry.slice.sliceIndex !== i + 1 || entry.slice.sliceCount !== list.length) {
        if (!affected.includes(entry.wave)) affected.push(entry.wave);
        entry.slice.sliceIndex = i + 1;
        entry.slice.sliceCount = list.length;
      }
    });
  }
  affected.sort((a, b) => a - b);
}
