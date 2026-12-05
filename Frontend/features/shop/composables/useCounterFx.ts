// A folha do livro de contas e as moedas do balcão da Taverna: geometria e movimento como funções puras do tempo
// (s desde o clique), em px da arte de 3840 (Y para baixo). Os componentes só desenham o resultado no canvas.
import { seeded } from '~/features/shop/composables/useLootBurst';

type Pt = [number, number];

// ---------- livro ----------

/**
 * O livro aberto no balcão, medido na pintura. O lombo (a dobra entre as páginas) vai do fundo `spineFar` à frente
 * `spineNear`; as páginas saem dele pelos vetores até os cantos de fora (à direita e à esquerda). A folha gira em
 * volta do lombo: em pé, ela sobe `lift` do próprio comprimento.
 */
export const BOOK = {
  spineFar: [2450, 1424] as Pt,
  spineNear: [2535, 1479] as Pt,
  right: { far: [262, 41] as Pt, near: [175, -14] as Pt },
  left: { far: [-190, -3] as Pt, near: [-198, 1] as Pt },
  /**
   * As páginas pintadas não são planas: arqueiam entre o lombo e a borda. Quanto cada borda sobe (px, negativo =
   * para cima) em pontos do lombo (u 0) à borda (u 1); a folha segue esse arco deitada e se endireita ao levantar.
   */
  arch: {
    rightFar: [
      [0, 0],
      [0.13, -22],
      [0.38, -26],
      [0.55, -27],
      [0.75, -18],
      [1, 0],
    ] as Pt[],
    rightNear: [
      [0, 0],
      [0.14, -21],
      [0.48, -17],
      [0.94, -3],
      [1, 0],
    ] as Pt[],
    leftFar: [
      [0, 0],
      [0.25, -18],
      [0.5, -16],
      [0.75, -9],
      [1, 0],
    ] as Pt[],
    leftNear: [
      [0, 0],
      [0.25, -23],
      [0.5, -22],
      [0.75, -14],
      [1, 0],
    ] as Pt[],
  },
  lift: 0.92,
  /** canvas: cobre as duas páginas e a folha em pé */
  box: { x: 2120, y: 1130, w: 640, h: 380 },
  /** virada e o tempo que a folha deitada à esquerda leva para sumir na pintura */
  seconds: 1.05,
  fade: 0.3,
} as const;

/** Faixas da folha (do lombo à borda): cada uma é um trecho reto com o seu ângulo; juntas, a folha curva. */
export const LEAF_STRIPS = 22;

const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Ângulo (rad, 0 = deitada à direita, π = deitada à esquerda) de cada ponto da folha, `u` de 0 (lombo) a 1 (borda).
 * Na subida a borda vai na frente (a folha enrola a partir do canto); na descida ela fica para trás (o ar segura).
 */
export function leafAngle(p: number, u: number, v = 0.5): number {
  const q = clamp(p, 0, 1);
  const base = Math.PI * easeInOut(q);
  // a folha é puxada pelo canto da frente: a borda da frente (v = 1) vai um pouco adiante da do fundo
  const bend = 0.8 * (0.8 + 0.4 * v) * Math.sin(2 * Math.PI * q) * Math.pow(u, 1.4);
  return clamp(base + bend, 0, Math.PI);
}

/** Com o mouse em cima: a metade de fora da folha levanta um pouco (mais no canto da frente) e "respira". */
export function leafHoverAngle(t: number, u: number, v = 1): number {
  const breath = 0.85 + 0.15 * Math.sin(2 * Math.PI * 0.8 * t);
  return 0.34 * Math.pow(u, 2) * (0.6 + 0.4 * v) * breath;
}

/** Quanto a folha desenhada aparece num ângulo: some perto da página pintada (sem emenda onde ela descola). */
export function leafReveal(a: number): number {
  const u = clamp((a - 0.04) / 0.16, 0, 1);
  return u * u * (3 - 2 * u);
}

/** Direção de um trecho da folha no ângulo `a`: deitada à direita, em pé (para cima) ou deitada à esquerda. */
function leafDir(a: number, right: Pt, left: Pt): Pt {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const len = Math.hypot(right[0], right[1]);
  const flat: Pt = c >= 0 ? [right[0] * c, right[1] * c] : [left[0] * -c, left[1] * -c];
  return [flat[0], flat[1] - s * len * BOOK.lift];
}

/** Arco da página em `u`, interpolado entre os pontos medidos. */
export function archAt(points: readonly Pt[], u: number): number {
  for (let i = 1; i < points.length; i += 1) {
    const [u1, d1] = points[i]!;
    if (u <= u1) {
      const [u0, d0] = points[i - 1]!;
      return d0 + ((d1 - d0) * (u - u0)) / Math.max(1e-6, u1 - u0);
    }
  }
  return 0;
}

export interface LeafShape {
  /** pontos da borda do fundo e da borda da frente, do lombo (0) à ponta (LEAF_STRIPS) */
  far: Pt[];
  near: Pt[];
  /** ângulo de cada faixa nas bordas do fundo e da frente */
  farAngles: number[];
  nearAngles: number[];
}

/**
 * A folha inteira para uma função de ângulo `angleAt(u, v)` (v = 0 na borda do fundo, 1 na da frente): soma os
 * trechos a partir do lombo, uma borda de cada vez.
 */
export function leafShape(angleAt: (u: number, v: number) => number): LeafShape {
  const far: Pt[] = [[...BOOK.spineFar]];
  const near: Pt[] = [[...BOOK.spineNear]];
  const farAngles: number[] = [];
  const nearAngles: number[] = [];
  for (let i = 0; i < LEAF_STRIPS; i += 1) {
    const u = (i + 0.5) / LEAF_STRIPS;
    const af = angleAt(u, 0);
    const an = angleAt(u, 1);
    farAngles.push(af);
    nearAngles.push(an);
    const df = leafDir(af, BOOK.right.far, BOOK.left.far);
    const dn = leafDir(an, BOOK.right.near, BOOK.left.near);
    const pf = far[i]!;
    const pn = near[i]!;
    far.push([pf[0] + df[0] / LEAF_STRIPS, pf[1] + df[1] / LEAF_STRIPS]);
    near.push([pn[0] + dn[0] / LEAF_STRIPS, pn[1] + dn[1] / LEAF_STRIPS]);
  }
  // o arco das páginas: inteiro com a folha deitada (de um lado ou do outro), nenhum com ela em pé
  const arched = (edge: Pt[], angles: number[], right: readonly Pt[], left: readonly Pt[]) =>
    edge.map((pt, i): Pt => {
      if (i === 0) return pt;
      const c = Math.cos(angles[i - 1]!);
      const u = i / LEAF_STRIPS;
      const dy = c >= 0 ? archAt(right, u) * c * c : archAt(left, u) * c * c;
      return [pt[0], pt[1] + dy];
    });
  return {
    far: arched(far, farAngles, BOOK.arch.rightFar, BOOK.arch.leftFar),
    near: arched(near, nearAngles, BOOK.arch.rightNear, BOOK.arch.leftNear),
    farAngles,
    nearAngles,
  };
}

/** Transparência da folha: inteira na virada; deitada à esquerda, some na pintura. */
export function leafAlpha(t: number): number {
  if (t <= BOOK.seconds) return 1;
  return clamp(1 - (t - BOOK.seconds) / BOOK.fade, 0, 1);
}

// ---------- moedas ----------

/** Moeda deitada na pintura: ~32 px de largura e aro de ~4 px; vista de ~24° de cima (achatada a 0,4). */
export const COIN = { r: 15, thick: 4, view: (24 * Math.PI) / 180 } as const;

/** O jogo das moedas: quantas saltam do monte, o tempo do voo, o quique, o rodopio até deitar e o sumiço. */
export const COIN_TOSS = {
  coins: 7,
  gravity: 2600,
  bounce: 0.16,
  settle: 0.5,
  rest: 0.35,
  fade: 0.3,
} as const;

/** De onde saem (topo do monte) e onde caem (mesa em volta do monte), na pintura. */
const TOSS_FROM: Pt[] = [
  [1003, 1440],
  [978, 1458],
  [1030, 1462],
  [955, 1478],
  [1050, 1478],
  [1000, 1475],
  [1075, 1488],
];
const TOSS_TO: Pt[] = [
  [930, 1527],
  [1120, 1512],
  [897, 1508],
  [1066, 1530],
  [968, 1536],
  [1140, 1497],
  [880, 1492],
];

export interface TossCoin {
  from: Pt;
  to: Pt;
  /** saída (s), duração do voo (s), velocidade do giro (rad/s) e giro inicial */
  delay: number;
  flight: number;
  spin: number;
  phase: number;
  /** inclinação do eixo do giro (rad): nem toda moeda gira certinha */
  roll: number;
}

export function makeCoinToss(seed = 5): TossCoin[] {
  const rand = seeded(seed);
  return TOSS_FROM.slice(0, COIN_TOSS.coins).map((from, i) => ({
    from,
    to: TOSS_TO[i]!,
    delay: i * 0.045 + rand() * 0.04,
    flight: 0.42 + rand() * 0.14,
    spin: (14 + rand() * 10) * (rand() < 0.5 ? -1 : 1),
    phase: rand() * Math.PI,
    roll: (rand() - 0.5) * 0.7,
  }));
}

export interface CoinState {
  x: number;
  y: number;
  /** inclinação da moeda (rad): 0 deitada, cara para cima; π/2 de pé */
  tilt: number;
  /** giro do desenho no plano da tela (rad) */
  roll: number;
  alpha: number;
  /** tocou a mesa neste instante ou antes (para o som) */
  landed: boolean;
}

/** Quando cada moeda toca a mesa pela primeira vez (s desde o clique): o som tilinta junto. */
export const coinLandTimes = (coins: TossCoin[]): number[] => coins.map((c) => c.delay + c.flight);

/** Velocidade com que a moeda chega à mesa e quanto dura o pulinho do quique. */
function landing(c: TossCoin) {
  const g = COIN_TOSS.gravity;
  const vLand = Math.abs((c.to[1] - c.from[1] + (g * c.flight * c.flight) / 2) / c.flight);
  const vUp = vLand * COIN_TOSS.bounce;
  return { vUp, hopT: (2 * vUp) / g };
}

/** Duração total do jogo das moedas (a última some). */
export function coinTossSeconds(coins: TossCoin[]): number {
  const t = COIN_TOSS;
  return Math.max(
    ...coins.map((c) => c.delay + c.flight + landing(c).hopT + t.settle + t.rest + t.fade),
  );
}

/**
 * Onde a moeda está `t` s depois do clique: voa em parábola girando, bate na mesa, dá um pulinho, rodopia
 * cada vez mais rápido e mais baixo (como moeda que deita) e some.
 */
export function coinAt(c: TossCoin, t: number): CoinState {
  const g = COIN_TOSS.gravity;
  const s = t - c.delay;
  if (s <= 0) return { x: c.from[0], y: c.from[1], tilt: 0, roll: 0, alpha: 0, landed: false };
  if (s < c.flight) {
    const vx = (c.to[0] - c.from[0]) / c.flight;
    const vy = (c.to[1] - c.from[1] - (g * c.flight * c.flight) / 2) / c.flight;
    return {
      x: c.from[0] + vx * s,
      y: c.from[1] + vy * s + (g * s * s) / 2,
      tilt: c.phase + c.spin * s,
      roll: c.roll,
      alpha: Math.min(1, s / 0.05),
      landed: false,
    };
  }
  // quique: sobe uma fração da velocidade de chegada
  const { vUp, hopT } = landing(c);
  const r = s - c.flight;
  if (r < hopT) {
    return {
      x: c.to[0] + 8 * Math.sign(c.to[0] - c.from[0]) * (r / hopT),
      y: c.to[1] - (vUp * r - (g * r * r) / 2),
      tilt: 0.45 * Math.sin((Math.PI * r) / hopT),
      roll: c.roll,
      alpha: 1,
      landed: true,
    };
  }
  // rodopio até deitar: a inclinação cai e o giro acelera
  const x = c.to[0] + 8 * Math.sign(c.to[0] - c.from[0]);
  const w = r - hopT;
  const settle = COIN_TOSS.settle;
  const u = Math.min(1, w / settle);
  const tilt = u < 1 ? 0.3 * Math.pow(1 - u, 1.8) * Math.abs(Math.sin(18 * w + 30 * w * w)) : 0;
  const after = w - settle - COIN_TOSS.rest;
  const alpha = after <= 0 ? 1 : clamp(1 - after / COIN_TOSS.fade, 0, 1);
  return { x, y: c.to[1], tilt, roll: c.roll * (1 - u), alpha, landed: true };
}

/**
 * A moeda vista daqui: a face é uma elipse de largura `2r` e altura `2r·|sen(vista + inclinação)|`; o aro aparece
 * do lado oposto, com altura `espessura·|cos(...)|`. `heads` diz se a face de cima está virada para cá.
 */
export function coinLook(tilt: number): { squash: number; rim: number; heads: boolean } {
  const a = COIN.view + tilt;
  return {
    squash: Math.max(0.06, Math.abs(Math.sin(a))),
    rim: COIN.thick * Math.cos(a),
    heads: Math.sin(a) >= 0,
  };
}

/** Brilhos no monte com o mouse em cima: onde piscam e com que atraso. */
export const COIN_GLINTS: Array<{ x: number; y: number; delay: number }> = [
  { x: 996, y: 1437, delay: 0 },
  { x: 958, y: 1484, delay: 0.45 },
  { x: 1045, y: 1468, delay: 0.85 },
  { x: 1093, y: 1486, delay: 1.25 },
];

/** Um brilho em estrela: acende e apaga a cada 1,6 s, cada um no seu tempo. */
export function glintAt(t: number, delay: number): number {
  const u = (((t - delay) % 1.6) + 1.6) % 1.6;
  return u < 0.5 ? Math.sin((Math.PI * u) / 0.5) : 0;
}
