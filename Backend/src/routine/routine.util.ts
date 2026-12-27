// Rotina Invisível (Fase 9): o que o dia já traz comprometido antes de qualquer missão. Funções puras, sem banco nem
// relógio do servidor: o dia chega como chave local do cliente (AAAA-MM-DD) e os horários são minutos do relógio de
// parede (0 a 1439), então não há conversão de fuso aqui (a rotina é "às 12h", onde quer que você esteja).

export const ROUTINE_KINDS = ['sleep', 'meal', 'commute', 'class', 'work', 'workout', 'other'] as const;
export type RoutineKind = (typeof ROUTINE_KINDS)[number];

/** Pesos e limites do orçamento num só lugar, para ajustar sem caçar números pelo código. */
export const ROUTINE_TUNING = {
  /** Só o sono desta duração em diante delimita o dia (acordar e dormir); cochilos viram bloco comum. */
  mainSleepMinMinutes: 180,
  /** Acordar e dormir quando não há bloco de sono principal. */
  defaultWakeMinute: 7 * 60,
  defaultBedMinute: 23 * 60,
  /** Vão menor que isto é transição, não janela: não conta como tempo livre. */
  minWindowMinutes: 15,
  /** Uma missão de um pomodoro (25 min de foco) cabe daqui para cima; janela menor aparece, mas não é tempo livre. */
  missionWindowMinutes: 25,
  /** Janela com menos que isto só aceita missão curta ("Manager"), nunca Bloco Maker. */
  makerWindowMinutes: 30,
  /** Fração do tempo livre que fica sem missão, como folga (o dia real atrasa e o plano subestima). */
  reserveFraction: 0.2,
  /** Até esta fração do tempo livre o dia está "folgado"; daí até 100% "apertado"; acima, "estourou". */
  tightFraction: 0.8,
} as const;

export interface RoutineBlockData {
  id: string;
  name: string;
  kind: RoutineKind;
  /** 0 (domingo) a 6 (sábado), como `Date#getUTCDay`. */
  daysOfWeek: number[];
  /** Minutos desde a meia-noite em que o bloco começa (0 a 1439). */
  startMinute: number;
  durationMinutes: number;
  isAnchor?: boolean;
  /** Quanto o bloco tira da Energia do dia (0 a 100). */
  energyCost?: number | null;
  /** Dias (AAAA-MM-DD) em que a ocorrência que COMEÇA nele não acontece. */
  exceptions?: string[];
  /** Compromisso de data única: acontece só neste dia, e `daysOfWeek` não vale. */
  onlyOn?: string;
}

/** Uma ocorrência na linha do dia: minutos relativos à meia-noite do dia pedido (pode ser negativo ou passar de 1440). */
export interface RoutineSegment {
  blockId: string;
  name: string;
  kind: RoutineKind;
  isAnchor: boolean;
  /** Compromisso de data única, e não um bloco da rotina. */
  isCommitment?: true;
  start: number;
  end: number;
}

export interface FreeWindow {
  start: number;
  end: number;
  minutes: number;
  /** `maker`: cabe um Bloco Maker; `manager`: só missões curtas. */
  fit: 'maker' | 'manager';
}

export interface DayBudget {
  date: string;
  wakeMinute: number;
  bedMinute: number;
  /** Os dois vieram de um bloco de sono, ou do padrão. */
  boundsFrom: 'sleep' | 'default';
  /** Do acordar ao dormir. */
  awakeMinutes: number;
  /** Tempo ocupado pela rotina dentro do dia acordado. */
  routineMinutes: number;
  freeMinutes: number;
  /** Folga reservada (fração do livre). */
  reserveMinutes: number;
  /** O que cabe planejar: livre menos a folga. É a capacidade do dia. */
  plannableMinutes: number;
  longestWindowMinutes: number;
  windows: FreeWindow[];
  /** A rotina dentro do dia acordado, cortada nos limites, em ordem. */
  fixed: RoutineSegment[];
  anchors: RoutineSegment[];
}

export type OvercommitState = 'comfortable' | 'tight' | 'over';

export interface Overcommit {
  state: OvercommitState;
  /** Planejado / livre (0 quando não há tempo livre nem plano). */
  ratio: number;
  overflowMinutes: number;
}

// --------------------------------------------------------------------------------------------------------- dias

const DAY_MS = 24 * 60 * 60 * 1000;
const noonUtc = (key: string) => Date.parse(`${key}T12:00:00.000Z`);
const pad = (n: number) => String(n).padStart(2, '0');

export const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_KEY.test(value)) return false;
  const time = noonUtc(value);
  return !Number.isNaN(time) && addDays(value, 0) === value;
}

export function addDays(key: string, days: number): string {
  const date = new Date(noonUtc(key) + days * DAY_MS);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export const weekdayOf = (key: string): number => new Date(noonUtc(key)).getUTCDay();

/** `750` é "12:30". Um bloco que passa da meia-noite volta ao começo do relógio. */
export const clockOf = (minute: number): string =>
  `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;

// ------------------------------------------------------------------------------------------------ ocorrências

/** A ocorrência do bloco que COMEÇA em `startDay`, posta na linha do dia `targetDay` (`offsetDays` = distância). */
function occurrenceStarting(
  block: RoutineBlockData,
  startDay: string,
  offsetDays: number,
): RoutineSegment | null {
  if (block.onlyOn ? block.onlyOn !== startDay : !block.daysOfWeek.includes(weekdayOf(startDay)))
    return null;
  if (block.exceptions?.includes(startDay)) return null;
  const start = offsetDays * 1440 + block.startMinute;
  return {
    blockId: block.id,
    name: block.name,
    kind: block.kind,
    isAnchor: block.isAnchor === true,
    ...(block.onlyOn ? { isCommitment: true as const } : {}),
    start,
    end: start + block.durationMinutes,
  };
}

/**
 * Todas as ocorrências que tocam o dia `date` ou os vizinhos: as que começam na véspera, no dia e no dia seguinte,
 * em minutos desde a meia-noite de `date`. Exceção remove só a ocorrência que começa naquele dia (o sono de 23h que
 * começa numa data com exceção some inteiro, inclusive a parte que cai na manhã seguinte).
 */
export function segmentsAround(blocks: RoutineBlockData[], date: string): RoutineSegment[] {
  const segments: RoutineSegment[] = [];
  for (const block of blocks) {
    for (const offset of [-1, 0, 1]) {
      const segment = occurrenceStarting(block, addDays(date, offset), offset);
      if (segment) segments.push(segment);
    }
  }
  return segments.sort((a, b) => a.start - b.start || a.end - b.end);
}

const isMainSleep = (s: RoutineSegment) =>
  s.kind === 'sleep' && s.end - s.start >= ROUTINE_TUNING.mainSleepMinMinutes;

/** Acordar e dormir do dia: o fim do sono principal da manhã e o começo do sono principal seguinte. */
export function dayBounds(segments: RoutineSegment[]): {
  wake: number;
  bed: number;
  from: 'sleep' | 'default';
} {
  const sleeps = segments.filter(isMainSleep);
  // acordar: o último sono principal que começa antes do meio-dia (do dia ou da véspera)
  const morning = sleeps.filter((s) => s.start < 720 && s.end > 0).sort((a, b) => b.end - a.end)[0];
  const wake = morning ? Math.max(0, morning.end) : ROUTINE_TUNING.defaultWakeMinute;
  // dormir: só o sono desta noite. O que termina antes da meia-noite é sesta (ainda se acorda hoje), e o da noite
  // seguinte não estica o dia até lá quando esta foi pulada
  const evening = sleeps
    .filter((s) => s.start > wake && s.end > 1440 && s.start < 1440 + 720)
    .sort((a, b) => a.start - b.start)[0];
  const bed = evening ? evening.start : ROUTINE_TUNING.defaultBedMinute;
  if (bed <= wake) {
    return {
      wake: ROUTINE_TUNING.defaultWakeMinute,
      bed: ROUTINE_TUNING.defaultBedMinute,
      from: 'default',
    };
  }
  return { wake, bed, from: morning || evening ? 'sleep' : 'default' };
}

/** Funde intervalos que se tocam ou se sobrepõem. */
function merge(intervals: Array<[number, number]>): Array<[number, number]> {
  const sorted = intervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Array<[number, number]> = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** O tempo em que cabe alguma missão: a brecha curta demais fica de fora. */
export const usableMinutes = (spans: number[]): number =>
  spans.reduce((sum, span) => (span >= ROUTINE_TUNING.missionWindowMinutes ? sum + span : sum), 0);

/** Orçamento do dia: do acordar ao dormir, o que a rotina ocupa, as janelas livres e quanto cabe planejar. */
export function buildDayBudget(blocks: RoutineBlockData[], date: string): DayBudget {
  const segments = segmentsAround(blocks, date);
  const { wake, bed, from } = dayBounds(segments);
  const awake = bed - wake;

  // o que ocupa o dia acordado: o sono que o delimita fica de fora no corte, e a sesta longa conta
  const inside: RoutineSegment[] = segments
    .map((s) => ({ ...s, start: Math.max(s.start, wake), end: Math.min(s.end, bed) }))
    .filter((s) => s.end > s.start);

  const busy = merge(inside.map((s) => [s.start, s.end] as [number, number]));
  const routineMinutes = busy.reduce((sum, [a, b]) => sum + (b - a), 0);

  const gaps: Array<[number, number]> = [];
  let cursor = wake;
  for (const [a, b] of busy) {
    if (a > cursor) gaps.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < bed) gaps.push([cursor, bed]);

  const windows: FreeWindow[] = gaps
    .filter(([a, b]) => b - a >= ROUTINE_TUNING.minWindowMinutes)
    .map(([a, b]) => ({
      start: a,
      end: b,
      minutes: b - a,
      fit: b - a >= ROUTINE_TUNING.makerWindowMinutes ? 'maker' : 'manager',
    }));

  const freeMinutes = usableMinutes(windows.map((w) => w.minutes));
  const reserveMinutes = Math.round(freeMinutes * ROUTINE_TUNING.reserveFraction);
  return {
    date,
    wakeMinute: wake,
    bedMinute: bed,
    boundsFrom: from,
    awakeMinutes: awake,
    routineMinutes,
    freeMinutes,
    reserveMinutes,
    plannableMinutes: freeMinutes - reserveMinutes,
    longestWindowMinutes: windows.reduce((max, w) => Math.max(max, w.minutes), 0),
    windows,
    fixed: inside,
    anchors: inside.filter((s) => s.isAnchor),
  };
}

/** Entre as janelas de agora, a que cobre a maior parte de uma janela antiga; -1 se nenhuma cobre. */
export function sameWindow(old: FreeWindow, windows: FreeWindow[]): number {
  const shared = windows.map(({ start, end }) => Math.min(end, old.end) - Math.max(start, old.start));
  const best = Math.max(0, ...shared);
  return best > 0 ? shared.indexOf(best) : -1;
}

/** Folgado, apertado ou estourou. Nunca bloqueia: só informa (e o resto vira oferta de mover para amanhã). */
export function overcommitState(plannedMinutes: number, freeMinutes: number): Overcommit {
  const planned = Math.max(0, plannedMinutes);
  const free = Math.max(0, freeMinutes);
  if (free === 0) {
    return { state: planned > 0 ? 'over' : 'comfortable', ratio: 0, overflowMinutes: planned };
  }
  const ratio = planned / free;
  const state: OvercommitState =
    ratio <= ROUTINE_TUNING.tightFraction ? 'comfortable' : ratio <= 1 ? 'tight' : 'over';
  return { state, ratio: Math.round(ratio * 1000) / 1000, overflowMinutes: Math.max(0, planned - free) };
}

/** O que ainda cabe planejar no dia depois de `minute`, com a mesma folga. */
export function plannableAfter(blocks: RoutineBlockData[], date: string, minute: number): number {
  const left = usableMinutes(
    buildDayBudget(blocks, date).windows.map(({ start, end }) => end - Math.max(start, minute)),
  );
  return Math.round(left * (1 - ROUTINE_TUNING.reserveFraction));
}

/** Capacidade da semana a partir de `startDay`: soma do que cabe planejar em cada dia. */
export function weeklyCapacity(
  blocks: RoutineBlockData[],
  startDay: string,
  days = 7,
): { minutes: number; perDay: Array<{ date: string; plannableMinutes: number }> } {
  const perDay = Array.from({ length: days }, (_, i) => {
    const date = addDays(startDay, i);
    return { date, plannableMinutes: buildDayBudget(blocks, date).plannableMinutes };
  });
  return { minutes: perDay.reduce((sum, d) => sum + d.plannableMinutes, 0), perDay };
}

/** Soma o custo de energia dos blocos do dia acordado que terminam depois de `afterMinute`. */
export function routineEnergyCost(blocks: RoutineBlockData[], date: string, afterMinute = 0): number {
  const costs = new Map(blocks.map((block) => [block.id, block.energyCost ?? 0]));
  return buildDayBudget(blocks, date)
    .fixed.filter((segment) => segment.end > afterMinute)
    .reduce((sum, segment) => sum + (costs.get(segment.blockId) ?? 0), 0);
}
