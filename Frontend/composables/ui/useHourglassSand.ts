// Areia da ampulheta da Sala de Campanhas: simulação pura (sem DOM), em px do recorte da ampulheta.
// A ampulheta inteira (moldura, vidro e areia) gira 180° em torno do centro do recorte; a areia obedece à
// gravidade na tela. Por isso há duas geometrias: a do vidro como pintado e a dele girado 180°, e a areia
// usa a da posição em que a ampulheta está. A areia é "área" (visão de lado) e o fluxo é constante, como
// numa ampulheta de verdade. Os grãos do fio são só enfeite. Quem desenha é `CalendarHourglass.vue`.

export interface GlassShape {
  /** contorno do vidro, em px do recorte */
  polygon: ReadonlyArray<readonly number[]>;
  centerX: number;
  neckY: number;
  glassTop: number;
  glassBottom: number;
}

export const FLOW_SECONDS = 36;
export const FLIP_SECONDS = 1.1;
/** fração do volume do funil de cima que a areia ocupa */
export const FILL = 0.62;
/** quanto da areia está em cima na pintura original (para o primeiro clique casar com ela) */
export const PAINTED_TOP_SHARE = 0.55;
/** inclinação do monte de baixo: px de altura por px para o lado */
export const REPOSE = 0.62;
const GRAVITY = 520;
const GRAINS_PER_SECOND = 70;

export interface Grain {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export type SandPhase = 'idle' | 'flipping' | 'running' | 'done';

/** O vidro numa posição (0: como pintado; 1: girado 180°), com as contas de nível e monte. */
export interface Geometry {
  shape: GlassShape;
  neck: number;
  bottomRow: number;
  /** meia-largura do vidro na linha y */
  hw: (y: number) => number;
  /** capacidade (px²) da câmara de cima */
  topCapacity: number;
  /** y da superfície plana de cima para um volume */
  topLevelOf: (volume: number) => number;
  /** largura da areia do monte de baixo na linha y, com o vértice em apex */
  heapWidth: (y: number, apex: number) => number;
  /** vértice do monte de baixo para um volume */
  apexOf: (volume: number) => number;
}

export interface SandView {
  phase: SandPhase;
  /** volume (px²) em cima e embaixo; a soma é sempre o total */
  top: number;
  bottom: number;
  /** y da superfície plana de cima */
  topLevel: number;
  /** y do vértice do monte de baixo */
  apex: number;
  /** o fio está caindo */
  streaming: boolean;
  grains: ReadonlyArray<Grain>;
  /** 0 a 1 durante a virada */
  flipProgress: number;
  /** quanto o conjunto está girado, em graus (0, 180, 360...: sempre cresce) */
  angle: number;
  /** elevação (0 a 1) durante a virada, para o pulo */
  lift: number;
  /** geometria da posição em que o vidro termina (durante a virada, já é a da posição seguinte) */
  geo: Geometry;
  /** quanto o conjunto estava girado ao começar esta virada (0, 180, 360...) */
  base: number;
  /** durante a virada, a areia como estava (gira junto com o vidro); some enquanto a nova se assenta */
  old: {
    top: number;
    bottom: number;
    topLevel: number;
    apex: number;
    geo: Geometry;
  } | null;
  /** 0 a 1: quanto a areia já se assentou na posição nova (1 fora da virada) */
  settle: number;
}

/** Meia-largura do vidro a cada linha inteira entre `glassTop` e `glassBottom`. */
export function halfWidths(shape: GlassShape): number[] {
  const result: number[] = [];
  const pts = shape.polygon;
  for (let y = Math.floor(shape.glassTop); y <= Math.ceil(shape.glassBottom); y++) {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]! as [number, number];
      const [x2, y2] = pts[(i + 1) % pts.length]! as [number, number];
      if ((y1 <= y && y2 >= y) || (y2 <= y && y1 >= y)) {
        const x = y1 === y2 ? x1 : x1 + ((y - y1) / (y2 - y1)) * (x2 - x1);
        min = Math.min(min, x, y1 === y2 ? x2 : x);
        max = Math.max(max, x, y1 === y2 ? x2 : x);
      }
    }
    result.push(Number.isFinite(min) ? Math.max(0, (max - min) / 2) : 0);
  }
  return result;
}

/** O vidro girado 180° em torno de `center` */
export function turnedShape(shape: GlassShape, center: readonly [number, number]): GlassShape {
  const [cx, cy] = center;
  return {
    polygon: shape.polygon.map(([x, y]) => [2 * cx - x!, 2 * cy - y!]),
    centerX: 2 * cx - shape.centerX,
    neckY: 2 * cy - shape.neckY,
    glassTop: 2 * cy - shape.glassBottom,
    glassBottom: 2 * cy - shape.glassTop,
  };
}

export function createGeometry(shape: GlassShape): Geometry {
  const first = Math.floor(shape.glassTop);
  const half = halfWidths(shape);
  const hw = (y: number) => half[Math.min(half.length - 1, Math.max(0, Math.round(y) - first))] ?? 0;
  const neck = Math.round(shape.neckY);
  const bottomRow = Math.round(shape.glassBottom);

  let topCapacity = 0;
  for (let y = first; y < neck; y++) topCapacity += 2 * hw(y);

  function topLevelOf(volume: number): number {
    let acc = 0;
    for (let y = neck - 1; y >= first; y--) {
      const row = 2 * hw(y);
      if (acc + row >= volume) return y + 1 - (volume - acc) / Math.max(row, 1e-6);
      acc += row;
    }
    return first;
  }

  const heapWidth = (y: number, apex: number) => 2 * Math.min(hw(y), Math.max(0, (y - apex) / REPOSE));

  function heapVolume(apex: number): number {
    let sum = 0;
    for (let y = neck; y <= bottomRow; y++) sum += heapWidth(y, apex);
    return sum;
  }

  /** bisseção: o volume cresce quando o vértice sobe */
  function apexOf(volume: number): number {
    if (volume <= 0) return bottomRow;
    let lo = neck - 60;
    let hi = bottomRow;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (heapVolume(mid) > volume) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  return { shape, neck, bottomRow, hw, topCapacity, topLevelOf, heapWidth, apexOf };
}

const smooth = (u: number) => u * u * (3 - 2 * u);
/** curva da virada: parte devagar, acelera no meio e assenta no fim */
export const flipEase = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

/**
 * @param shape o vidro como pintado
 * @param center centro do recorte, em torno do qual a ampulheta gira
 */
export function createSand(shape: GlassShape, center: readonly [number, number]) {
  const geos = [createGeometry(shape), createGeometry(turnedShape(shape, center))];
  const total = geos[0]!.topCapacity * FILL;
  const flow = total / FLOW_SECONDS;

  let phase: SandPhase = 'idle';
  /** posição de repouso: 0 como pintada, 1 girada 180° */
  let turned = 0;
  let top = total * PAINTED_TOP_SHARE;
  let bottom = total - top;
  let fromTop = top;
  let toTop = top;
  let flipClock = 0;
  let turns = 0;
  let grains: Grain[] = [];
  let emit = 0;
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  function view(): SandView {
    const flipping = phase === 'flipping';
    const geo = geos[flipping ? 1 - turned : turned]!;
    const p = flipping ? Math.min(1, flipClock / FLIP_SECONDS) : 0;
    // durante a virada a areia antiga gira com o vidro e a nova se assenta por baixo, em 45%-85% do giro
    const nowTop = flipping ? toTop : top;
    const nowBottom = total - nowTop;
    const oldGeo = geos[turned]!;
    return {
      phase,
      top: nowTop,
      bottom: nowBottom,
      topLevel: geo.topLevelOf(nowTop),
      apex: geo.apexOf(nowBottom),
      streaming: phase === 'running' && top > 0,
      grains,
      flipProgress: p,
      angle: turns * 180 + (flipping ? 180 * flipEase(p) : 0),
      lift: flipping ? Math.sin(Math.PI * p) : 0,
      geo,
      base: turns * 180,
      old: flipping
        ? { top, bottom, topLevel: oldGeo.topLevelOf(top), apex: oldGeo.apexOf(bottom), geo: oldGeo }
        : null,
      settle: flipping ? smooth(Math.min(1, Math.max(0, (p - 0.45) / 0.4))) : 1,
    };
  }

  /** Vira a ampulheta: o que estava embaixo passa para cima. Ignorado durante a própria virada. */
  function flip(): boolean {
    if (phase === 'flipping') return false;
    fromTop = top;
    toTop = total - top;
    flipClock = 0;
    grains = [];
    phase = 'flipping';
    return true;
  }

  function step(dt: number) {
    const d = Math.min(dt, 0.05);
    if (phase === 'flipping') {
      flipClock += d;
      if (flipClock >= FLIP_SECONDS) {
        top = toTop;
        bottom = total - top;
        turned = 1 - turned;
        turns += 1;
        phase = top > 0.5 ? 'running' : 'done';
      }
    } else if (phase === 'running') {
      const geo = geos[turned]!;
      const moved = Math.min(top, flow * d);
      top -= moved;
      bottom = total - top;
      emit += GRAINS_PER_SECOND * d;
      while (emit >= 1) {
        emit -= 1;
        grains.push({
          x: geo.shape.centerX + (random() - 0.5) * 1.6,
          y: geo.shape.neckY,
          vx: (random() - 0.5) * 3,
          vy: 8 + random() * 10,
        });
      }
      if (top <= 0.0001) {
        top = 0;
        bottom = total;
        phase = 'done';
      }
    }
    if (grains.length) {
      const geo = geos[turned]!;
      const apex = geo.apexOf(bottom);
      grains = grains.filter((g) => {
        g.vy += GRAVITY * d;
        g.y += g.vy * d;
        g.x += g.vx * d;
        const ground = apex + REPOSE * Math.abs(g.x - geo.shape.centerX);
        return g.y < Math.min(ground, geo.shape.glassBottom - 1);
      });
    }
  }

  /** Falta algo para animar (virada, fluxo ou grãos no ar)? */
  const busy = () => phase === 'flipping' || phase === 'running' || grains.length > 0;

  return { geos, total, flow, view, flip, step, busy };
}

export type SandSim = ReturnType<typeof createSand>;
