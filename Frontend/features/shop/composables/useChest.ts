// Baú de loot da Taverna em 3D: geometria procedural, câmera e a linha do tempo da abertura, sem WebGL aqui.
// Tudo em px da arte (3840 de largura). No modelo, a origem é o centro do fundo do baú, Y cresce para CIMA e Z vem
// para a frente (a frente do baú fica em z = +profundidade/2). Quem desenha é `ShopChest3D.vue`.
import {
  identity,
  multiply,
  rotX,
  rotY,
  rotZ,
  translate,
  transformPoint,
  type Mat4,
} from '~/composables/scene/meshMath';
import type { ArtBox } from '~/features/shop/composables/useShopScene';

/** Material de cada triângulo (o shader pinta cada um com a sua paleta). */
export const MAT = { wood: 0, iron: 1, inside: 2, gold: 3, gem: 4, hole: 5 } as const;

export interface ChestMesh {
  positions: Float32Array;
  normals: Float32Array;
  /** material por vértice (`MAT`) */
  mats: Float32Array;
  /** coordenada das tábuas: o shader escurece as juntas onde ela cruza um inteiro */
  grains: Float32Array;
  /**
   * posição na face (u, v, em px da arte) e o tamanho dela (U, V): o shader desenha o traço escuro da pintura
   * perto das bordas de cada face (tábua, cinta, espelho da fechadura)
   */
  surfs: Float32Array;
}

type V3 = [number, number, number];
type Surf = [number, number, number, number];

/** coordenada de tábua das faces lisas (sem juntas nem veios) */
const NO_PLANK = -1;
const FLAT: [number, number, number, number] = [NO_PLANK, NO_PLANK, NO_PLANK, NO_PLANK];
/** face sem borda desenhada (tampas curvas, ouro, gemas) */
const NO_EDGE: Surf = [500, 500, 1000, 1000];
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

class Builder {
  private p: number[] = [];
  private n: number[] = [];
  private m: number[] = [];
  private g: number[] = [];
  private s: number[] = [];

  /** Quadrilátero plano (a, b, c, d em volta), com material e a coordenada de tábua de cada canto. */
  quad(a: V3, b: V3, c: V3, d: V3, normal: V3, mat: number, grain: [number, number, number, number]) {
    const U = dist(a, b);
    const V = dist(a, d);
    const surfs: Surf[] = [
      [0, 0, U, V],
      [U, 0, U, V],
      [U, V, U, V],
      [0, V, U, V],
    ];
    const vs = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vert(vs[i]!, normal, mat, grain[i]!, surfs[i]!);
  }

  /** Quadrilátero com normal e posição na superfície por canto (superfícies curvas). */
  smoothQuad(
    v: [V3, V3, V3, V3],
    ns: [V3, V3, V3, V3],
    mat: number,
    grains: [number, number, number, number],
    surfs: [Surf, Surf, Surf, Surf] = [NO_EDGE, NO_EDGE, NO_EDGE, NO_EDGE],
  ) {
    for (const i of [0, 1, 2, 0, 2, 3]) this.vert(v[i]!, ns[i]!, mat, grains[i]!, surfs[i]!);
  }

  tri(a: V3, b: V3, c: V3, normal: V3, mat: number) {
    this.vert(a, normal, mat, NO_PLANK, NO_EDGE);
    this.vert(b, normal, mat, NO_PLANK, NO_EDGE);
    this.vert(c, normal, mat, NO_PLANK, NO_EDGE);
  }

  private vert(p: V3, n: V3, mat: number, grain: number, surf: Surf) {
    this.p.push(...p);
    this.n.push(...n);
    this.m.push(mat);
    this.g.push(grain);
    this.s.push(...surf);
  }

  build(): ChestMesh {
    return {
      positions: new Float32Array(this.p),
      normals: new Float32Array(this.n),
      mats: new Float32Array(this.m),
      grains: new Float32Array(this.g),
      surfs: new Float32Array(this.s),
    };
  }
}

/** Caixa fechada de `x0..x1`, `y0..y1`, `z0..z1`, num material só (as juntas das tábuas correm na horizontal). */
function box(
  b: Builder,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  mat: number,
  plank = 0,
) {
  const g = (y: number) => (plank ? y / plank : NO_PLANK);
  const side: [number, number, number, number] = [g(y0), g(y0), g(y1), g(y1)];
  const flat = FLAT;
  // frente, fundo, esquerda, direita, cima, baixo
  b.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], mat, side);
  b.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], mat, side);
  b.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], mat, side);
  b.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], mat, side);
  b.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], mat, flat);
  b.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], mat, flat);
}

/** Medidas de um baú pintado (vêm de `shop-sprites.json`, medidas por `build_props.py`). */
export interface ChestSpec extends ArtBox {
  /** canto de baixo à esquerda da frente, em px da arte */
  front: number[];
  frontW: number;
  /** largura do lado à vista; negativa quando o lado à vista é o esquerdo */
  side: number;
  /** quanto o fundo do baú sobe na pintura em relação à frente (px; o tampo quase não aparece) */
  rise?: number;
  /** luz a mais (0 a ~0,4): os baús perto da tocha e das velas são mais claros na pintura */
  exposure?: number;
  bodyH: number;
  lidH: number;
  /** madeira escura, média, clara; ferro escuro, médio, claro; contorno */
  palette: string[];
  plate: ArtBox;
}

export interface ChestGeometry {
  width: number;
  depth: number;
  bodyH: number;
  /** altura do arco da tampa (raio vertical da meia elipse) */
  lidH: number;
  /** quanto o fundo anda na tela por px de profundidade (a perspectiva "cavaleira" da pintura) */
  shear: { x: number; y: number };
  /** giro só para a luz: o lado à vista pega um pouco de luz, como na pintura */
  lightYaw: number;
  /** onde fica a origem do modelo (centro do fundo), em px da arte */
  origin: { x: number; y: number };
}

/** profundidade típica de um baú, como fração da largura */
const DEPTH_RATIO = 0.62;

/**
 * Câmera da pintura: os baús foram desenhados em perspectiva cavaleira (a frente de verdade, as bordas de baixo na
 * horizontal e o lado à vista inclinado para o fundo), então a "câmera" é um cisalhamento: cada px de profundidade
 * leva o ponto `shear.x` px para o lado e `shear.y` px para cima. Z continua sendo a profundidade (para o z-buffer).
 */
export const cameraFor = (g: Pick<ChestGeometry, 'shear'>): Mat4 =>
  new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, -g.shear.x, -g.shear.y, 1, 0, 0, 0, 0, 1]);

/** Só para as normais (a luz): o baú girado para o lado à vista e visto um pouco de cima. */
export const lightViewFor = (g: Pick<ChestGeometry, 'lightYaw'>): Mat4 =>
  multiply(rotX(10), rotY(g.lightYaw));

/**
 * Do baú pintado ao modelo: a frente tem a largura e a altura pintadas, a profundidade é a de um baú comum (ou o
 * lado à vista, se for maior), e a origem é posta para o canto de baixo à esquerda da frente cair no mesmo ponto da
 * pintura.
 */
export function chestGeometry(spec: ChestSpec): ChestGeometry {
  const width = spec.frontW;
  const depth = Math.max(width * DEPTH_RATIO, Math.abs(spec.side));
  const rise = spec.rise ?? 0;
  const shear = { x: spec.side / depth, y: rise / depth };
  const lean = (Math.atan(Math.abs(spec.side) / Math.max(1, width) / DEPTH_RATIO) * 180) / Math.PI;
  const g: ChestGeometry = {
    width,
    depth,
    bodyH: spec.bodyH,
    lidH: Math.max(4, spec.lidH - rise / 2),
    shear,
    lightYaw: spec.side >= 0 ? -lean : lean,
    origin: { x: 0, y: 0 },
  };
  const corner = transformPoint(cameraFor(g), [-width / 2, 0, depth / 2]);
  g.origin = { x: spec.front[0]! - corner[0], y: spec.front[1]! + corner[1] };
  return g;
}

/** Ponto do modelo (com a matriz `model`) em px da arte. */
export function projectChest(g: ChestGeometry, model: Mat4, p: V3) {
  const v = transformPoint(multiply(cameraFor(g), model), p);
  return { x: g.origin.x + v[0], y: g.origin.y - v[1], depth: v[2] };
}

export type ChestPartRole = 'body' | 'lid' | 'latch' | 'loot';

export interface ChestPart {
  id: string;
  role: ChestPartRole;
  mesh: ChestMesh;
}

const LID_STEPS = 18;

/** Tampa abaulada: meia elipse no plano YZ, de x0 a x1; `inner` vira as normais para dentro (o forro). */
function lidShell(
  b: Builder,
  g: ChestGeometry,
  x0: number,
  x1: number,
  grow: number,
  mat: number,
  inner = false,
) {
  const rz = g.depth / 2 + grow;
  const ry = g.lidH + grow;
  const at = (a: number): { p: (x: number) => V3; n: V3 } => {
    const y = g.bodyH + ry * Math.sin(a);
    const z = rz * Math.cos(a);
    const nx = Math.sin(a) / ry;
    const nz = Math.cos(a) / rz;
    const len = Math.hypot(nx, nz) || 1;
    const sign = inner ? -1 : 1;
    return { p: (x: number): V3 => [x, y, z], n: [0, (sign * nx) / len, (sign * nz) / len] };
  };
  // comprimento do arco até cada passo: a borda da frente, a de trás e as das pontas ganham o traço escuro
  const arc = [0];
  for (let i = 0; i < LID_STEPS; i++) {
    const p0 = at((i / LID_STEPS) * Math.PI).p(0);
    const p1 = at(((i + 1) / LID_STEPS) * Math.PI).p(0);
    arc.push(arc[i]! + dist(p0, p1));
  }
  const U = x1 - x0;
  const V = arc[LID_STEPS]!;
  for (let i = 0; i < LID_STEPS; i++) {
    const a0 = (i / LID_STEPS) * Math.PI;
    const a1 = ((i + 1) / LID_STEPS) * Math.PI;
    const s0 = at(a0);
    const s1 = at(a1);
    // as tábuas da tampa correm ao comprido: a junta é o ângulo (8 tábuas no arco, 3 ou 4 à vista na frente)
    const g0 = (i / LID_STEPS) * 8;
    const g1 = ((i + 1) / LID_STEPS) * 8;
    const v0 = arc[i]!;
    const v1 = arc[i + 1]!;
    b.smoothQuad(
      [s0.p(x0), s0.p(x1), s1.p(x1), s1.p(x0)],
      [s0.n, s0.n, s1.n, s1.n],
      mat,
      [g0, g0, g1, g1],
      [
        [0, v0, U, V],
        [U, v0, U, V],
        [U, v1, U, V],
        [0, v1, U, V],
      ],
    );
  }
}

/** Tampa lateral da tampa abaulada (meia elipse cheia), virada para `side` (−1 esquerda, +1 direita). */
function lidCap(
  b: Builder,
  g: ChestGeometry,
  x: number,
  grow: number,
  side: -1 | 1,
  mat: number,
  normal: V3 = [side, 0, 0],
) {
  const rz = g.depth / 2 + grow;
  const ry = g.lidH + grow;
  const center: V3 = [x, g.bodyH, 0];
  for (let i = 0; i < LID_STEPS; i++) {
    const a0 = (i / LID_STEPS) * Math.PI;
    const a1 = ((i + 1) / LID_STEPS) * Math.PI;
    const p0: V3 = [x, g.bodyH + ry * Math.sin(a0), rz * Math.cos(a0)];
    const p1: V3 = [x, g.bodyH + ry * Math.sin(a1), rz * Math.cos(a1)];
    if (side > 0) b.tri(center, p1, p0, normal, mat);
    else b.tri(center, p0, p1, normal, mat);
  }
}

/** Meio elipsoide (o monte de ouro) ou elipsoide inteiro (as gemas). */
function ellipsoid(b: Builder, c: V3, r: V3, mat: number, half: boolean, steps = 14) {
  const rings = half ? steps / 2 : steps;
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < steps; i++) {
      const at = (ii: number, jj: number): [V3, V3] => {
        const theta = (jj / steps) * Math.PI;
        const phi = (ii / steps) * Math.PI * 2;
        const n: V3 = [
          Math.sin(theta) * Math.cos(phi),
          Math.cos(theta),
          Math.sin(theta) * Math.sin(phi),
        ];
        return [[c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]], n];
      };
      const [p00, n00] = at(i, j);
      const [p10, n10] = at(i + 1, j);
      const [p11, n11] = at(i + 1, j + 1);
      const [p01, n01] = at(i, j + 1);
      b.smoothQuad([p00, p01, p11, p10], [n00, n01, n11, n10], mat, FLAT);
    }
  }
}

/** Placa de ferro chata (contorno convexo no plano da frente), de `z0` a `z1`: a face da frente e as bordas. */
function plateShape(b: Builder, outline: [number, number][], z0: number, z1: number, mat: number) {
  const cx = outline.reduce((sum, p) => sum + p[0], 0) / outline.length;
  const cy = outline.reduce((sum, p) => sum + p[1], 0) / outline.length;
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i]!;
    const [x1, y1] = outline[(i + 1) % outline.length]!;
    b.tri([cx, cy, z1], [x0, y0, z1], [x1, y1, z1], [0, 0, 1], mat);
    // borda: normal para fora (o contorno corre no sentido anti-horário)
    const nx = y1 - y0;
    const ny = -(x1 - x0);
    const len = Math.hypot(nx, ny) || 1;
    b.quad([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1], [nx / len, ny / len, 0], mat, FLAT);
  }
}

/** Contorno em "U": reto em cima, meia-volta embaixo (anti-horário, começando no canto de cima à direita). */
function uOutline(cx: number, hw: number, top: number, bottom: number, steps = 10): [number, number][] {
  const pts: [number, number][] = [
    [cx + hw, top],
    [cx - hw, top],
  ];
  const cy = bottom + hw;
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * Math.PI;
    pts.push([cx + hw * Math.cos(a), cy + hw * Math.sin(a)]);
  }
  return pts;
}

/** Medidas das peças em relação ao baú, tiradas dos quatro baús pintados (são todos do mesmo feitio). */
export const CHEST_PARTS = {
  /** cinta de cima do corpo e aro de baixo da tampa (fração da altura do corpo) */
  topBand: 0.14,
  lidRim: 0.12,
  /** cinta do pé (fração da altura do corpo) */
  footBand: 0.15,
  /** colunas dos cantos (fração da largura) */
  post: 0.075,
  /** espelho em U: largura (fração da largura), quanto sobe acima da junta e desce abaixo (fração do corpo) */
  hasp: { w: 0.21, up: 0.15, down: 0.42 },
} as const;

/**
 * Peças do baú, no feitio da pintura. Corpo: caixa aberta em cima (madeira por fora, forro escuro por dentro), com
 * moldura de ferro grossa: cinta em cima e no pé, colunas nos quatro cantos; as tábuas ficam no painel entre elas.
 * Tampa: meia elipse de tábuas ao comprido, com aro em baixo, cintas nas pontas e, em cada ponta, um arco largo em
 * volta de um painel de madeira. Fechadura: o espelho grande em U com a fenda, preso na tampa (sobe com ela). Dentro:
 * o monte de moedas e três gemas.
 */
export function buildChest(g: ChestGeometry): ChestPart[] {
  const W = g.width / 2;
  const D = g.depth / 2;
  const H = g.bodyH;
  const P = CHEST_PARTS;
  const wall = Math.max(4, g.width * 0.05);
  const topBand = Math.max(3, H * P.topBand);
  const foot = Math.max(3, H * P.footBand);
  const post = Math.max(3, g.width * P.post);
  const o = 1.6;
  // tábuas do painel entre as cintas: 3 na frente e nos lados
  const plank = (H - topBand - foot) / 3;
  const gy = (y: number) => (y - foot) / plank;
  const parts: ChestPart[] = [];

  const body = new Builder();
  // por fora: frente, fundo e lados (sem tampo: o baú abre)
  const planks: [number, number, number, number] = [gy(0), gy(0), gy(H), gy(H)];
  body.quad([-W, 0, D], [W, 0, D], [W, H, D], [-W, H, D], [0, 0, 1], MAT.wood, planks);
  body.quad([W, 0, -D], [-W, 0, -D], [-W, H, -D], [W, H, -D], [0, 0, -1], MAT.wood, planks);
  body.quad([-W, 0, -D], [-W, 0, D], [-W, H, D], [-W, H, -D], [-1, 0, 0], MAT.wood, planks);
  body.quad([W, 0, D], [W, 0, -D], [W, H, -D], [W, H, D], [1, 0, 0], MAT.wood, planks);
  body.quad([-W, 0, -D], [W, 0, -D], [W, 0, D], [-W, 0, D], [0, -1, 0], MAT.wood, FLAT);
  // forro (as paredes vistas de dentro) e o piso
  const iw = W - wall;
  const id = D - wall;
  const inner: [number, number, number, number] = [0, 0, 3, 3];
  body.quad([iw, wall, id], [-iw, wall, id], [-iw, H, id], [iw, H, id], [0, 0, -1], MAT.inside, inner);
  body.quad(
    [-iw, wall, -id],
    [iw, wall, -id],
    [iw, H, -id],
    [-iw, H, -id],
    [0, 0, 1],
    MAT.inside,
    inner,
  );
  body.quad(
    [-iw, wall, id],
    [-iw, wall, -id],
    [-iw, H, -id],
    [-iw, H, id],
    [1, 0, 0],
    MAT.inside,
    inner,
  );
  body.quad([iw, wall, -id], [iw, wall, id], [iw, H, id], [iw, H, -id], [-1, 0, 0], MAT.inside, inner);
  const flat = FLAT;
  body.quad(
    [-iw, wall, id],
    [iw, wall, id],
    [iw, wall, -id],
    [-iw, wall, -id],
    [0, 1, 0],
    MAT.inside,
    flat,
  );
  // borda de cima das paredes (o ferro da boca do baú)
  body.quad([-W, H, D], [W, H, D], [iw, H, id], [-iw, H, id], [0, 1, 0], MAT.iron, flat);
  body.quad([W, H, -D], [-W, H, -D], [-iw, H, -id], [iw, H, -id], [0, 1, 0], MAT.iron, flat);
  body.quad([-W, H, -D], [-W, H, D], [-iw, H, id], [-iw, H, -id], [0, 1, 0], MAT.iron, flat);
  body.quad([W, H, D], [W, H, -D], [iw, H, -id], [iw, H, id], [0, 1, 0], MAT.iron, flat);
  // moldura de ferro: cinta de cima, cinta do pé e as quatro colunas (um pouco maiores que o corpo)
  box(body, -W - o, W + o, H - topBand, H, -D - o, D + o, MAT.iron);
  box(body, -W - o, W + o, 0, foot, -D - o, D + o, MAT.iron);
  for (const x of [-W - o, W + o - post]) {
    box(body, x, x + post, 0, H, D - post, D + o, MAT.iron);
    box(body, x, x + post, 0, H, -D - o, -D + post, MAT.iron);
  }
  // a argola da fechadura no corpo (fica à vista quando o espelho sobe com a tampa)
  const lw = g.width * 0.05;
  box(body, -lw, lw, H - topBand * 2.2, H - topBand * 0.6, D + o, D + o + 2.5, MAT.iron);
  box(
    body,
    -lw * 0.4,
    lw * 0.4,
    H - topBand * 1.8,
    H - topBand * 1.1,
    D + o + 2.5,
    D + o + 3.2,
    MAT.hole,
  );
  parts.push({ id: 'body', role: 'body', mesh: body.build() });

  const lid = new Builder();
  const rim = Math.max(3, H * P.lidRim);
  // as cintas das pontas da tampa e o arco das pontas: mais largos que as colunas, como na pintura
  const strap = post * 1.25;
  const ring = Math.max(3, Math.min(D, g.lidH) * 0.26);
  lidShell(lid, g, -W, W, 0, MAT.wood);
  lidShell(lid, g, -W + wall, W - wall, -wall, MAT.inside, true);
  lidCap(lid, g, -W, 0, -1, MAT.wood);
  lidCap(lid, g, W, 0, 1, MAT.wood);
  // forro das pontas (vistas de dentro quando a tampa abre)
  lidCap(lid, g, -W + wall, -wall, 1, MAT.inside);
  lidCap(lid, g, W - wall, -wall, -1, MAT.inside);
  // cintas nas pontas da tampa
  lidShell(lid, g, -W - o, -W - o + strap, o, MAT.iron);
  lidShell(lid, g, W + o - strap, W + o, o, MAT.iron);
  lidCap(lid, g, -W - o, o, -1, MAT.iron);
  lidCap(lid, g, W + o, o, 1, MAT.iron);
  // a ponta da tampa: arco largo de ferro em volta de um painel de madeira (com o traço escuro entre os dois)
  lidCap(lid, g, -W - o - 0.4, o - ring + 1.4, -1, MAT.hole);
  lidCap(lid, g, W + o + 0.4, o - ring + 1.4, 1, MAT.hole);
  // o painel da ponta é pintado quase tão claro quanto a frente: a normal dele se inclina para quem olha
  const panel = (side: -1 | 1): V3 => {
    const n: V3 = [side * 0.55, 0.25, 0.8];
    const len = Math.hypot(...n);
    return [n[0] / len, n[1] / len, n[2] / len];
  };
  lidCap(lid, g, -W - o - 0.8, o - ring, -1, MAT.wood, panel(-1));
  lidCap(lid, g, W + o + 0.8, o - ring, 1, MAT.wood, panel(1));
  // aro de baixo da tampa (frente e pontas): junto com a cinta de cima do corpo, a faixa grossa da junta
  box(lid, -W - o, W + o, H, H + rim, D - 1, D + o, MAT.iron);
  box(lid, -W - o, -W - o + strap, H, H + rim, -D - o, D + o, MAT.iron);
  box(lid, W + o - strap, W + o, H, H + rim, -D - o, D + o, MAT.iron);
  parts.push({ id: 'lid', role: 'lid', mesh: lid.build() });

  // espelho da fechadura em U, preso no aro da tampa, com a fenda escura; sobe com a tampa e salta ao destrancar
  const latch = new Builder();
  const hw = (g.width * P.hasp.w) / 2;
  const top = H + H * P.hasp.up;
  const bottom = H - H * P.hasp.down;
  const z0 = D + o + 3.4;
  plateShape(latch, uOutline(0, hw, top, bottom), z0 - 2, z0 + 2.6, MAT.iron);
  // a borda chanfrada pintada: um traço escuro por dentro da borda e o miolo um pouco à frente
  const inset = Math.max(1.6, hw * 0.16);
  plateShape(latch, uOutline(0, hw - inset, top - inset, bottom + inset), z0 + 2.6, z0 + 2.9, MAT.hole);
  const core = inset + 1.3;
  plateShape(latch, uOutline(0, hw - core, top - core, bottom + core), z0 + 2.9, z0 + 3.3, MAT.iron);
  const sw = hw * 0.2;
  const slotTop = top - (top - bottom) * 0.28;
  const slotBottom = bottom + (top - bottom) * 0.24;
  plateShape(latch, uOutline(0, sw, slotTop, slotBottom, 6), z0 + 3.3, z0 + 3.7, MAT.hole);
  parts.push({ id: 'latch', role: 'latch', mesh: latch.build() });

  const loot = new Builder();
  ellipsoid(loot, [0, H * 0.64, 0], [iw * 0.94, H * 0.5, id * 0.88], MAT.gold, true);
  const gem = (x: number, y: number, z: number, r: number) =>
    ellipsoid(
      loot,
      [x, y, z],
      [g.width * r, g.width * r * 0.85, g.width * r * 0.85],
      MAT.gem,
      false,
      10,
    );
  gem(-iw * 0.38, H * 1.06, id * 0.1, 0.055);
  gem(iw * 0.42, H * 1.02, -id * 0.15, 0.05);
  gem(iw * 0.02, H * 1.12, -id * 0.3, 0.045);
  parts.push({ id: 'loot', role: 'loot', mesh: loot.build() });
  return parts;
}

/** Caixa do canvas: o baú com folga dos lados e bastante espaço em cima, para a tampa aberta caber. */
export function chestCanvasBox(spec: ArtBox): ArtBox {
  const padX = Math.round(spec.w * 0.3);
  const up = Math.round(spec.h * 1.5);
  const down = Math.round(spec.h * 0.12);
  return { x: spec.x - padX, y: spec.y - up, w: spec.w + 2 * padX, h: spec.h + up + down };
}

// ---------- movimento ----------

/** A abertura: tremor, fechadura, tampa e luz. A biblioteca abre em `libraryAt`. */
export const CHEST_OPEN = {
  shake: 0.42,
  latch: 0.42,
  lidFrom: 0.5,
  lidTo: 1.05,
  angle: 104,
  libraryAt: 1.5,
} as const;
export const CHEST_CLOSE = { seconds: 0.5 } as const;

export interface ChestPose {
  /** ângulo da tampa (graus, 0 fechada) */
  lid: number;
  /** inclinação do corpo (graus) e deslocamentos (px da arte) do tremor e do pulo */
  tilt: number;
  shiftX: number;
  hop: number;
  /** 0 a 1: a lingueta saltou */
  latch: number;
  /** 0 a 1: luz que sai de dentro */
  glow: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, t: number) => {
  const u = clamp01((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/** easeOutBack: passa um pouco do alvo e volta (a tampa bate no limite da dobradiça). */
function outBack(u: number, overshoot = 1.9): number {
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + overshoot * Math.pow(u - 1, 2);
}

/** Pose da abertura no instante `t` (s desde o clique). Depois de `lidTo` a tampa fica aberta e a luz pulsa. */
export function chestOpenPose(t: number): ChestPose {
  const o = CHEST_OPEN;
  if (t <= 0) return { lid: 0, tilt: 0, shiftX: 0, hop: 0, latch: 0, glow: 0 };
  // tremor que cresce: alguma coisa lá dentro quer sair; a tampa bate (pulinhos de poucos graus)
  const shaking = t < o.shake;
  const env = shaking ? Math.sin((Math.PI * t) / o.shake) : 0;
  const tilt = shaking ? 2.4 * env * Math.sin(2 * Math.PI * 11 * t) : 0;
  const shiftX = shaking ? 1.6 * env * Math.sin(2 * Math.PI * 13 * t + 1) : 0;
  const rattle = shaking && t > 0.12 ? 5 * Math.abs(Math.sin(2 * Math.PI * 7 * t)) * env : 0;
  // o pulo quando a fechadura cede
  const hopU = (t - o.latch) / 0.2;
  const hop = hopU > 0 && hopU < 1 ? 7 * Math.sin(Math.PI * hopU) : 0;
  const latch = smooth(o.latch, o.latch + 0.1, t);
  const lidU = clamp01((t - o.lidFrom) / (o.lidTo - o.lidFrom));
  const opened = lidU > 0 ? o.angle * outBack(lidU) : 0;
  const lid = Math.max(rattle, opened);
  const glow =
    smooth(o.lidFrom - 0.05, o.lidFrom + 0.3, t) *
    (t > o.lidTo ? 0.88 + 0.12 * Math.sin(2 * Math.PI * 1.3 * t) : 1);
  return { lid, tilt, shiftX, hop, latch, glow };
}

export const CHEST_REST: ChestPose = { lid: 0, tilt: 0, shiftX: 0, hop: 0, latch: 0, glow: 0 };

/** Mouse em cima: um chacoalho curto (o loot se mexe lá dentro), depois a tampa fica entreaberta, respirando, com
 * a luz do ouro escapando pela fresta. */
export const CHEST_HOVER = { rattle: 0.45, peek: 8, breath: 2, glow: 0.6 } as const;

export function chestHoverPose(t: number): ChestPose {
  const h = CHEST_HOVER;
  if (t <= 0) return { ...CHEST_REST };
  const shaking = t < h.rattle;
  const env = shaking ? Math.sin((Math.PI * t) / h.rattle) : 0;
  const tilt = shaking ? 1.3 * env * Math.sin(2 * Math.PI * 10 * t) : 0;
  const shiftX = shaking ? 0.8 * env * Math.sin(2 * Math.PI * 12 * t + 1) : 0;
  const bumps = shaking ? 4 * env * Math.abs(Math.sin(2 * Math.PI * 6 * t)) : 0;
  const lift = smooth(0.25, 0.65, t);
  const peek = lift * (h.peek + h.breath * Math.sin(2 * Math.PI * 0.6 * (t - 0.25)));
  const glow = smooth(0.2, 0.7, t) * h.glow * (0.85 + 0.15 * Math.sin(2 * Math.PI * 1.3 * t));
  return { lid: Math.max(bumps, peek), tilt, shiftX, hop: 0, latch: 0, glow };
}

/** Mistura duas poses (k = 0 é `a`, 1 é `b`): a saída do hover e a passagem do hover para a abertura. */
export function blendPose(a: ChestPose, b: ChestPose, k: number): ChestPose {
  const mix = (x: number, y: number) => x + (y - x) * k;
  return {
    lid: mix(a.lid, b.lid),
    tilt: mix(a.tilt, b.tilt),
    shiftX: mix(a.shiftX, b.shiftX),
    hop: mix(a.hop, b.hop),
    latch: mix(a.latch, b.latch),
    glow: mix(a.glow, b.glow),
  };
}

/** Fechando: a tampa cai (acelera), bate com um quique pequeno e a luz se apaga. */
export function chestClosePose(t: number): ChestPose {
  const u = clamp01(t / CHEST_CLOSE.seconds);
  const fall = 0.72;
  let lid: number;
  if (u < fall) {
    const k = u / fall;
    lid = CHEST_OPEN.angle * (1 - k * k);
  } else {
    lid = 6 * Math.sin((Math.PI * (u - fall)) / (1 - fall));
  }
  const hop = u >= fall && u < fall + 0.12 ? -1.5 * Math.sin((Math.PI * (u - fall)) / 0.12) : 0;
  return {
    lid: Math.max(0, lid),
    tilt: 0,
    shiftX: 0,
    hop,
    latch: 1 - smooth(0.6, 1, u),
    glow: 1 - smooth(0, 0.7, u),
  };
}

/** Matrizes de cada papel na pose: o corpo treme e pula; a tampa gira na dobradiça de trás. */
export function partMatrices(g: ChestGeometry, pose: ChestPose): Record<ChestPartRole, Mat4> {
  const base = multiply(translate(pose.shiftX, pose.hop, 0), rotZ(pose.tilt));
  const hinge = multiply(
    translate(0, g.bodyH, -g.depth / 2),
    multiply(rotX(-pose.lid), translate(0, -g.bodyH, g.depth / 2)),
  );
  const lid = multiply(base, hinge);
  // a lingueta acompanha a tampa e, ao abrir a fechadura, sai um pouco para a frente
  const latch = multiply(lid, translate(0, pose.latch * 3, pose.latch * 2));
  return { body: base, lid, latch, loot: base };
}

export { identity };
