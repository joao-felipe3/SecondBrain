/**
 * Marionete 2D (player próprio, sem dependências): o formato que `scripts/hall-life/rive_rig.py` grava
 * em `puppet.json` — imagens pintadas, malhas ligadas a ossos (skinning linear), animações por
 * keyframes lineares e um sorteio simples de gestos.
 *
 * Matrizes 2D afins como [a, b, c, d, tx, ty]:  x' = a·x + c·y + tx,  y' = b·x + d·y + ty.
 */

export type Mat2D = [number, number, number, number, number, number];

export interface PuppetBone {
  id: string;
  parent: string | null;
  /** só no osso raiz: origem no artboard */
  x?: number;
  y?: number;
  /** radianos; na raiz é o ângulo no mundo, nos filhos é relativo ao pai */
  rotation: number;
  length: number;
  /** escala uniforme em volta da origem (ex.: garganta estufando no gole); padrão 1 */
  scale?: number;
}

export interface PuppetMesh {
  /** posições na pose de ligação (pares x, y, em px do artboard) */
  v: number[];
  /** sem `uv`: a textura cobre o retângulo da imagem no artboard (`meshUv` calcula de `v`) */
  uv?: number[];
  tri: number[];
  /** por vértice: [osso0, peso0, osso1, peso1] (índices em `bones` desta malha) */
  w: number[];
  bones: string[];
  /** matriz de cada osso no momento da ligação */
  bind: Mat2D[];
  /**
   * Alvos de forma (blend shapes): parâmetro -> deslocamento (dx, dy) por vértice, na pose de ligação.
   * A posição vira `v + Σ valor(parâmetro)·Δ` antes do skinning (ex.: `massa` engorda o corpo).
   */
  morphs?: Record<string, number[]>;
}

/** Rampa suave da opacidade por um parâmetro: 0 até `from`, 1 a partir de `to` (padrão 0 → 1). */
export interface PuppetParamRamp {
  param: string;
  from?: number;
  to?: number;
}

export interface PuppetDrawable {
  id: string;
  image: string;
  opacity: number;
  mesh?: PuppetMesh;
  /** opacidade multiplicada pela rampa do parâmetro (ex.: a pintura "pesada" aparece com `massa`) */
  opacityBy?: PuppetParamRamp;
  /** usa a malha de outra peça (mesma geometria, outra pintura); resolvida por `resolveSharedMeshes` */
  meshFrom?: string;
  /**
   * Com `meshFrom`: a textura é amostrada em `v + Δ(param)` em vez de `v` (a pintura-alvo do alvo de forma:
   * no valor 1 a malha chega em `v + Δ` e mostra essa pintura sem distorção).
   */
  uvMorph?: string;
}

/** Parâmetro contínuo vindo de fora (ex.: registros do jogador), 0..1. */
export interface PuppetParam {
  default: number;
  /** segundos da transição até o valor novo (padrão do player, ~1,2 s); curto para a boca seguir o canto */
  ease?: number;
}

/** Deslocamento de pose somado ao osso, escalado pelo valor do parâmetro (ex.: cansaço abaixa a cabeça). */
export interface PuppetPoseOffset {
  rotation?: number;
  length?: number;
  scale?: number;
}

/** Estado que dura entre gestos (ex.: sujeira da barba); a camada k aparece quando o valor passa de k. */
export interface PuppetVar {
  max: number;
  layers: string[];
}

/** Durante o gesto, entre os quadros `from` e `until`, a variável soma `add` ou vai até `to`. */
export interface PuppetEffect {
  var: string;
  add?: number;
  to?: number;
  from: number;
  until: number;
}

export type PuppetState = Record<string, number>;

export interface PuppetAnim {
  name: string;
  frames: number;
  effects?: PuppetEffect[];
  /** peso relativo no sorteio (padrão 1) */
  weight?: number;
  /** peso do sorteio multiplicado por esta variável (0 = nunca; ex.: só limpa a barba se estiver suja) */
  weightBy?: string;
  /** objeto -> propriedade (rotation | length | scale | opacity) -> [[quadro, valor]] */
  tracks: Record<string, Record<string, [number, number][]>>;
  /** trilhas que se repetem (ex.: dedilhar a cada tempo): objeto -> período em quadros */
  periods?: Record<string, number>;
}

/**
 * Música de quem toca em loop (ex.: bardo): eventos [tempo, nota, ganho, duração em tempos], contados
 * do início do trecho; o trecho dura um múltiplo de `length` tempos e a música recomeça junto.
 */
export interface PuppetMusic {
  bpm: number;
  bar: number;
  length: number;
  events: [number, string, number, number][];
}

export interface PuppetCue {
  beat: number;
  note: string;
  gain: number;
  /** quanto a nota soa antes de abafar */
  seconds: number;
}

/**
 * Intensidade do movimento por um parâmetro: a rotação de cada osso animado se afasta da pose neutra (`rest`, em
 * radianos, relativa ao pai) `at0` vezes com o parâmetro em 0 e `at1` vezes em 1. O ritmo não muda, só a amplitude
 * (ex.: o Bardo dedilha de leve ao fundo e com vontade quando canta). `at0By` troca o `at0` de alguns ossos
 * (ex.: o pé fica parado enquanto ele não canta).
 */
export interface PuppetAmp {
  param: string;
  at0: number;
  at1: number;
  rest: Record<string, number>;
  at0By?: Record<string, number>;
}

export interface Puppet {
  size: [number, number];
  fps: number;
  /** asset -> [arquivo, x, y, largura, altura] no artboard */
  images: Record<string, [string, number, number, number, number]>;
  bones: PuppetBone[];
  /** de trás para a frente */
  draw: PuppetDrawable[];
  anims: PuppetAnim[];
  idleMs: [number, number];
  weights: { idle: number; gesture: number };
  vars?: Record<string, PuppetVar>;
  music?: PuppetMusic;
  /** parâmetros contínuos aceitos (os que faltarem na entrada usam `default`) */
  params?: Record<string, PuppetParam>;
  /** parâmetro -> osso -> deslocamento somado à pose (vezes o valor do parâmetro) */
  paramPose?: Record<string, Record<string, PuppetPoseOffset>>;
  /** velocidade da animação: `at0` com o parâmetro em 0, `at1` em 1 (ex.: respira devagar cansado) */
  rateBy?: { param: string; at0: number; at1: number };
  ampBy?: PuppetAmp;
}

export type PuppetParams = Record<string, number>;

export function createPuppetRenderGate() {
  let dirty = true;
  return {
    invalidate() {
      dirty = true;
    },
    shouldRender(animating: boolean): boolean {
      return dirty || animating;
    },
    rendered() {
      dirty = false;
    },
  };
}

export interface PuppetPose {
  bones: Record<string, { rotation: number; length: number; scale: number }>;
  opacity: Record<string, number>;
}

/** Valor de uma trilha no quadro `frame` (interpolação linear, segura nas pontas). */
export function sampleTrack(keys: [number, number][], frame: number): number {
  if (!keys.length) return 0;
  if (frame <= keys[0]![0]) return keys[0]![1];
  const last = keys[keys.length - 1]!;
  if (frame >= last[0]) return last[1];
  let lo = 0;
  let hi = keys.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (keys[mid]![0] <= frame) lo = mid;
    else hi = mid;
  }
  const [f0, v0] = keys[lo]!;
  const [f1, v1] = keys[hi]!;
  return v0 + ((v1 - v0) * (frame - f0)) / (f1 - f0);
}

/** Pose: valores de repouso, sobrescritos pela animação ativa (se houver) no quadro dado. */
export function evalPose(p: Puppet, anim: PuppetAnim | null, frame: number): PuppetPose {
  const pose: PuppetPose = { bones: {}, opacity: {} };
  for (const b of p.bones)
    pose.bones[b.id] = { rotation: b.rotation, length: b.length, scale: b.scale ?? 1 };
  for (const d of p.draw) pose.opacity[d.id] = d.opacity;
  if (!anim) return pose;
  for (const [obj, props] of Object.entries(anim.tracks)) {
    const period = anim.periods?.[obj];
    const f = period ? ((frame % period) + period) % period : frame;
    for (const [prop, keys] of Object.entries(props)) {
      const val = sampleTrack(keys, f);
      if (prop === 'opacity') pose.opacity[obj] = val;
      else if (pose.bones[obj] && (prop === 'rotation' || prop === 'length' || prop === 'scale'))
        pose.bones[obj][prop] = val;
    }
  }
  return pose;
}

export function multiply(m: Mat2D, n: Mat2D): Mat2D {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function invert(m: Mat2D): Mat2D {
  const det = m[0] * m[3] - m[1] * m[2];
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

const rot = (r: number, tx = 0, ty = 0, k = 1): Mat2D => [
  k * Math.cos(r),
  k * Math.sin(r),
  -k * Math.sin(r),
  k * Math.cos(r),
  tx,
  ty,
];

/**
 * Matriz no mundo de cada osso. Raiz: T(x, y)·R(rotação)·S(escala). Filho: começa na ponta do pai —
 * mundo(pai)·T(comprimento do pai, 0)·R(rotação)·S(escala).
 */
export function boneWorlds(p: Puppet, pose: PuppetPose): Record<string, Mat2D> {
  const out: Record<string, Mat2D> = {};
  for (const b of p.bones) {
    const v = pose.bones[b.id]!;
    if (!b.parent) {
      out[b.id] = rot(v.rotation, b.x ?? 0, b.y ?? 0, v.scale);
    } else {
      const parent = out[b.parent]!;
      const tip = multiply(parent, [1, 0, 0, 1, pose.bones[b.parent]!.length, 0]);
      out[b.id] = multiply(tip, rot(v.rotation, 0, 0, v.scale));
    }
  }
  return out;
}

/** Deforma a malha (skinning linear: soma dos pesos × mundo(osso)·inverso(ligação)). */
export function skinMesh(
  mesh: PuppetMesh,
  worlds: Record<string, Mat2D>,
  out: Float32Array,
  /** posições já deformadas pelos alvos de forma (`morphMesh`); sem elas, a pose de ligação */
  positions: ArrayLike<number> = mesh.v,
): Float32Array {
  const mats = mesh.bones.map((id, i) => multiply(worlds[id]!, invert(mesh.bind[i]!)));
  const n = mesh.v.length / 2;
  for (let k = 0; k < n; k++) {
    const x = positions[2 * k]!;
    const y = positions[2 * k + 1]!;
    let ox = 0;
    let oy = 0;
    for (let s = 0; s < 2; s++) {
      const wt = mesh.w[4 * k + 2 * s + 1]!;
      if (!wt) continue;
      const m = mats[mesh.w[4 * k + 2 * s]!]!;
      ox += wt * (m[0] * x + m[2] * y + m[4]);
      oy += wt * (m[1] * x + m[3] * y + m[5]);
    }
    out[2 * k] = ox;
    out[2 * k + 1] = oy;
  }
  return out;
}

/** Coordenadas de textura da malha: as gravadas, ou a posição de ligação dentro do retângulo da imagem. */
export function meshUv(mesh: PuppetMesh, rect: [string, number, number, number, number]): Float32Array {
  if (mesh.uv) return new Float32Array(mesh.uv);
  const [, x, y, w, h] = rect;
  const out = new Float32Array(mesh.v.length);
  for (let k = 0; k < mesh.v.length; k += 2) {
    out[k] = (mesh.v[k]! - x) / w;
    out[k + 1] = (mesh.v[k + 1]! - y) / h;
  }
  return out;
}

/**
 * Liga as peças com `meshFrom` à malha da peça de origem (o mesmo objeto de `v`/`tri`/`w`, sem cópia; só a `uv`
 * é nova). Chamada uma vez depois de carregar o JSON; peças com `meshFrom` de uma origem sem malha ficam sem.
 */
export function resolveSharedMeshes(p: Puppet): void {
  const byId = new Map(p.draw.map((d) => [d.id, d]));
  for (const d of p.draw) {
    if (!d.meshFrom || d.mesh) continue;
    const src = byId.get(d.meshFrom)?.mesh;
    if (!src) continue;
    const rect = p.images[d.image]!;
    const deltas = d.uvMorph ? src.morphs?.[d.uvMorph] : undefined;
    const shifted = deltas ? src.v.map((x, i) => x + deltas[i]!) : src.v;
    d.mesh = { ...src, uv: Array.from(meshUv({ ...src, v: shifted, uv: undefined }, rect)) };
  }
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Variáveis no quadro `frame` do gesto, partindo do estado `s` (sem gesto: o próprio estado). */
export function varsAt(p: Puppet, anim: PuppetAnim | null, frame: number, s: PuppetState): PuppetState {
  const out = { ...s };
  for (const e of anim?.effects ?? []) {
    const v0 = out[e.var] ?? 0;
    const target = clamp(e.to ?? v0 + (e.add ?? 0), 0, p.vars?.[e.var]?.max ?? Infinity);
    const u = clamp((frame - e.from) / Math.max(1, e.until - e.from), 0, 1);
    out[e.var] = v0 + (target - v0) * u;
  }
  return out;
}

/** Camadas de estado: a k-ésima vai aparecendo enquanto o valor sobe de k para k + 1. */
export function applyVars(p: Puppet, s: PuppetState, opacity: Record<string, number>): void {
  for (const [name, v] of Object.entries(p.vars ?? {})) {
    v.layers.forEach((id, k) => {
      opacity[id] = (opacity[id] ?? 1) * clamp((s[name] ?? 0) - k, 0, 1);
    });
  }
}

// ===== Parâmetros contínuos (avatar do jogador: massa, cansaço...) =====

/** Valores de todos os parâmetros do boneco: os dados, limitados a 0..1, ou o `default` de cada um. */
export function resolveParams(p: Puppet, given: PuppetParams = {}): PuppetParams {
  const out: PuppetParams = {};
  for (const [name, def] of Object.entries(p.params ?? {})) {
    const v = given[name];
    out[name] = typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : def.default;
  }
  return out;
}

/**
 * Posições da malha com os alvos de forma aplicados (`v + Σ valor·Δ`). Sem alvos ativos devolve a própria
 * `mesh.v` (sem cópia), então bonecos antigos não pagam nada a mais.
 */
export function morphMesh(mesh: PuppetMesh, params: PuppetParams, out: Float32Array): ArrayLike<number> {
  const active = Object.entries(mesh.morphs ?? {}).filter(([name]) => (params[name] ?? 0) !== 0);
  if (!active.length) return mesh.v;
  for (let i = 0; i < mesh.v.length; i++) out[i] = mesh.v[i]!;
  for (const [name, deltas] of active) {
    const t = params[name]!;
    for (let i = 0; i < deltas.length; i++) out[i] = out[i]! + t * deltas[i]!;
  }
  return out;
}

/** Soma à pose os deslocamentos de cada parâmetro, escalados pelo valor (escala multiplica: 1 + valor·Δ). */
export function applyParamPose(p: Puppet, pose: PuppetPose, params: PuppetParams): void {
  for (const [name, bones] of Object.entries(p.paramPose ?? {})) {
    const t = params[name] ?? 0;
    if (!t) continue;
    for (const [id, off] of Object.entries(bones)) {
      const b = pose.bones[id];
      if (!b) continue;
      if (off.rotation) b.rotation += t * off.rotation;
      if (off.length) b.length += t * off.length;
      if (off.scale) b.scale *= 1 + t * off.scale;
    }
  }
}

/** Escala o quanto cada osso de `ampBy.rest` se afasta da pose neutra (ver `PuppetAmp`). */
export function applyAmp(p: Puppet, pose: PuppetPose, params: PuppetParams): void {
  const amp = p.ampBy;
  if (!amp) return;
  const t = clamp(params[amp.param] ?? 0, 0, 1);
  for (const [id, rest] of Object.entries(amp.rest)) {
    const b = pose.bones[id];
    const at0 = amp.at0By?.[id] ?? amp.at0;
    const k = at0 + (amp.at1 - at0) * t;
    if (b && k !== 1) b.rotation = rest + (b.rotation - rest) * k;
  }
}

const smoothstep = (a: number, b: number, x: number) => {
  if (b <= a) return x >= b ? 1 : 0;
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

/** Multiplica a opacidade das camadas com `opacityBy` pela rampa suave do parâmetro. */
export function applyParamOpacity(
  p: Puppet,
  params: PuppetParams,
  opacity: Record<string, number>,
): void {
  for (const d of p.draw) {
    if (!d.opacityBy) continue;
    const { param, from = 0, to = 1 } = d.opacityBy;
    opacity[d.id] = (opacity[d.id] ?? d.opacity) * smoothstep(from, to, params[param] ?? 0);
  }
}

/** Velocidade da animação pelos parâmetros (1 sem `rateBy`). */
export function playbackRate(p: Puppet, params: PuppetParams): number {
  if (!p.rateBy) return 1;
  const t = params[p.rateBy.param] ?? 0;
  return p.rateBy.at0 + (p.rateBy.at1 - p.rateBy.at0) * t;
}

/**
 * Próximo passo da vida do personagem: parado de novo (peso `idle`) ou um gesto (peso `gesture`
 * cada, vezes a variável `weightBy` se houver — de estado ou parâmetro). Devolve o índice do gesto ou -1.
 */
export function pickNext(p: Puppet, rng: () => number = Math.random, s: PuppetState = {}): number {
  const w = p.anims.map(
    (a) => p.weights.gesture * (a.weight ?? 1) * (a.weightBy ? (s[a.weightBy] ?? 0) : 1),
  );
  const total = p.weights.idle + w.reduce((x, y) => x + y, 0);
  let r = rng() * total - p.weights.idle;
  if (r < 0) return -1;
  for (let i = 0; i < p.anims.length; i++) {
    r -= w[i]!;
    if (r < 0 && w[i]! > 0) return i;
  }
  return -1;
}

/**
 * Notas que começam entre os quadros `f0` (exclusivo) e `f1` (inclusivo) de um trecho — tocadas no
 * mesmo relógio da animação, então a mão desenhada e o som andam juntos.
 */
export function cuesBetween(m: PuppetMusic, fps: number, f0: number, f1: number): PuppetCue[] {
  const perBeat = (fps * 60) / m.bpm;
  const out: PuppetCue[] = [];
  const r0 = Math.max(0, Math.floor(f0 / perBeat / m.length));
  const r1 = Math.floor(f1 / perBeat / m.length);
  for (let rep = r0; rep <= r1; rep++) {
    for (const [beat, note, gain, dur] of m.events) {
      const f = (rep * m.length + beat) * perBeat;
      if (f > f0 && f <= f1)
        out.push({ beat: rep * m.length + beat, note, gain, seconds: (dur * 60) / m.bpm });
    }
  }
  return out;
}
