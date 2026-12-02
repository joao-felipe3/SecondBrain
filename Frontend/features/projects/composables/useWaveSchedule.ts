// "Cronograma de Ondas" (dados de GET /projects/:id/schedule; ver wave-schedule.util.ts no Backend).
// Aqui fica a geometria: posição de cada onda e marco no eixo do tempo e a janela "perto de agora".

export type ScheduleWaveState = 'completed' | 'current' | 'future';
export type ScheduleMarkerKind = 'today' | 'deadline' | 'milestone' | 'finish_planned' | 'finish_actual';

export interface ScheduleWave {
  waveNumber: number;
  startDate: string;
  endDate: string;
  state: ScheduleWaveState;
  hours: number;
  doneHours: number;
  taskCount: number;
  doneCount: number;
  detailed: boolean;
  packages: string[];
}

export interface ScheduleMarker {
  kind: ScheduleMarkerKind;
  date: string;
  label: string;
}

export interface ScheduleSlice {
  packageName: string;
  goal: string;
  hours: number;
  part: string;
  detailed: boolean;
  taskCount: number;
  doneCount: number;
}

export interface WaveSchedule {
  range: { start: string; end: string } | null;
  waves: ScheduleWave[];
  markers: ScheduleMarker[];
  current: (ScheduleWave & { slices: ScheduleSlice[] }) | null;
}

/** Quantas ondas a janela "perto de agora" mostra: a atual e as seguintes */
export const NEAR_WAVES = 4;

const time = (iso: string) => new Date(iso).getTime();

/** Posição (0–100%) de uma data dentro de um intervalo */
export function pct(date: string, start: string, end: string): number {
  const span = time(end) - time(start);
  if (span <= 0) return 0;
  return Math.max(0, Math.min(100, ((time(date) - time(start)) / span) * 100));
}

/** Barra de uma onda no eixo: início e largura em %, com largura mínima para continuar visível */
export function waveBar(
  wave: Pick<ScheduleWave, 'startDate' | 'endDate'>,
  start: string,
  end: string,
  minWidth = 0.4,
): { left: number; width: number } {
  const left = pct(wave.startDate, start, end);
  const right = pct(wave.endDate, start, end);
  return { left, width: Math.max(minWidth, right - left) };
}

/** Viradas de ano dentro do intervalo, para as marcas do eixo */
export function yearTicks(start: string, end: string): Array<{ year: number; left: number }> {
  const a = new Date(start);
  const b = new Date(end);
  const ticks: Array<{ year: number; left: number }> = [];
  for (let y = a.getUTCFullYear() + 1; y <= b.getUTCFullYear(); y++) {
    const iso = new Date(Date.UTC(y, 0, 1)).toISOString();
    ticks.push({ year: y, left: pct(iso, start, end) });
  }
  return ticks;
}

/** A onda atual e as próximas (ou as últimas, se o projeto acabou), para a visão aproximada */
export function nearWaves(waves: ScheduleWave[], count = NEAR_WAVES): ScheduleWave[] {
  const i = waves.findIndex((w) => w.state === 'current');
  if (i < 0) return waves.slice(-count);
  return waves.slice(i, i + count);
}

export function markerPriority(kind: ScheduleMarkerKind): number {
  return ['today', 'deadline', 'finish_actual', 'finish_planned', 'milestone'].indexOf(kind);
}

export const formatHours = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')}h`;

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function stateLabel(state: ScheduleWaveState): string {
  if (state === 'completed') return 'Concluída';
  if (state === 'current') return 'Atual';
  return 'Planejada';
}

/** Frase do topo: onde você está e quando termina */
export function scheduleSentence(s: WaveSchedule): string {
  if (s.waves.length === 0) return 'Planeje as ondas na página EAP (WBS) & Ondas para ver o cronograma.';
  const total = s.waves.length;
  const done = s.waves.filter((w) => w.state === 'completed').length;
  const cur = s.current;
  const finish =
    s.markers.find((m) => m.kind === 'finish_actual') ??
    s.markers.find((m) => m.kind === 'finish_planned');
  const parts = [
    cur ? `Onda ${cur.waveNumber} de ${total}` : `${done} de ${total} ondas concluídas`,
    cur ? `termina em ${formatShortDate(cur.endDate)}` : '',
    finish ? `${finish.label.toLowerCase()}: ${formatShortDate(finish.date)}` : '',
  ].filter(Boolean);
  return `${parts.join(' · ')}.`;
}

export type LabelAnchor = 'start' | 'center' | 'end';

/** Alinhamento do rótulo: perto das bordas ele cresce para dentro (senão sai cortado) */
export function labelAnchor(left: number): LabelAnchor {
  if (left > 82) return 'end';
  if (left < 12) return 'start';
  return 'center';
}

/**
 * Rótulos dos marcos em faixas (até `lanes`), sem se sobreporem: cada rótulo ocupa um intervalo
 * estimado pelo tamanho do texto (`charPct` % por caractere) a partir do alinhamento.
 */
export function markerLanes(
  markers: ScheduleMarker[],
  start: string,
  end: string,
  charPct = 0.95,
  lanes = 3,
): Array<ScheduleMarker & { left: number; lane: number; anchor: LabelAnchor }> {
  const placed = markers
    .map((m) => {
      const left = pct(m.date, start, end);
      const anchor = labelAnchor(left);
      const width = (m.label.length + 11) * charPct; // rótulo + " · dd/mm/aa"
      const from = anchor === 'start' ? left : anchor === 'end' ? left - width : left - width / 2;
      return { ...m, left, anchor, lane: 0, from, to: from + width };
    })
    .sort((a, b) => a.from - b.from || markerPriority(a.kind) - markerPriority(b.kind));
  const laneEnd: number[] = Array.from({ length: lanes }, () => Number.NEGATIVE_INFINITY);
  for (const m of placed) {
    let lane = laneEnd.findIndex((e) => m.from >= e + 1);
    if (lane < 0) lane = laneEnd.indexOf(Math.min(...laneEnd));
    m.lane = lane;
    laneEnd[lane] = m.to;
  }
  return placed.map(({ from: _from, to: _to, ...m }) => m);
}
