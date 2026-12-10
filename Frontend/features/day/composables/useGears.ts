// Engrenagens da parede esquerda do /day em 3D: geometria, encaixe dos dentes e movimento, sem WebGL aqui.
// Tudo em px da arte (3840 de largura). O modelo usa Y para CIMA (a tela inverte no `project`), então um ponto da
// arte (x, y) vira (x, -y). Quem desenha é `features/day/components/DayGears.vue`.

import { cylinderMesh, sphereMesh, type Mesh } from '~/features/calendar/composables/useArmillary';
import {
  identity,
  multiply,
  rotX,
  rotY,
  rotZ,
  translate,
  type Mat4,
} from '~/composables/scene/meshMath';

export { identity, multiply, rotZ, translate, type Mat4, type Mesh };

/** Retângulo do canvas na arte: a parede lisa à esquerda (região livre: x 0 a 0,14 e y 0,10 a 0,64). */
export const GEARS_BOX = { x: 0, y: 310, w: 540, h: 860 } as const;

/** Passo dos dentes (módulo): igual em todas as rodas, senão elas não se encaixam. */
export const MODULE = 15.8;

const toRad = (deg: number) => (deg * Math.PI) / 180;

export interface GearSpec {
  id: 'main' | 'upper' | 'lower';
  teeth: number;
  /** centro na arte (px) */
  x: number;
  y: number;
  /** raio primitivo: onde os dentes se tocam */
  pitch: number;
  /** +1 gira como a roda grande, -1 ao contrário */
  dir: 1 | -1;
  /** ângulo inicial (graus), calculado para os dentes de uma caberem nos vãos da outra */
  phase: number;
  /** quantas vezes gira mais que a roda grande (relação de dentes) */
  ratio: number;
}

const pitchOf = (teeth: number) => (teeth * MODULE) / 2;

/** A roda grande é o relógio: ponteiros no centro e marcas de hora. Fica onde a parede é mais larga. */
const MAIN = { teeth: 24, x: 236, y: 670 } as const;

/**
 * Posiciona uma roda tocando a grande, na direção `deg` (graus, Y para cima). A direção é arredondada para um múltiplo
 * do passo angular da roda grande: assim há um dente dela exatamente no ponto de contato, e a fase da outra é o vão.
 */
function meshing(id: GearSpec['id'], teeth: number, deg: number): GearSpec {
  const stepMain = (2 * Math.PI) / MAIN.teeth;
  const theta = Math.round(toRad(deg) / stepMain) * stepMain;
  const dist = pitchOf(MAIN.teeth) + pitchOf(teeth);
  const step = (2 * Math.PI) / teeth;
  // no ponto de contato a outra roda mostra um vão: (theta + pi - rot) = meio passo
  const phaseRad = theta + Math.PI - step / 2;
  return {
    id,
    teeth,
    x: MAIN.x + Math.cos(theta) * dist,
    y: MAIN.y - Math.sin(theta) * dist,
    pitch: pitchOf(teeth),
    dir: -1,
    phase: (phaseRad * 180) / Math.PI,
    ratio: MAIN.teeth / teeth,
  };
}

export const GEARS: readonly GearSpec[] = [
  {
    id: 'main',
    teeth: MAIN.teeth,
    x: MAIN.x,
    y: MAIN.y,
    pitch: pitchOf(MAIN.teeth),
    dir: 1,
    phase: 0,
    ratio: 1,
  },
  meshing('upper', 10, 125),
  meshing('lower', 8, -35),
];

/** Pêndulo: preso atrás da roda grande (o pivô fica escondido) e pendurado para baixo. */
export const PENDULUM = {
  pivot: { x: MAIN.x, y: 750 },
  length: 340,
  bobRadius: 46,
  /** amplitude (graus) e período (s) do balanço */
  amplitude: 12,
  period: 2,
} as const;

/** Giro da roda grande, em graus por segundo: devagar, uma volta a cada dois minutos. */
export const WHEEL_SPEED = 3;
/** Com o mouse em cima, as rodas aceleram por este fator (e voltam ao normal ao sair). */
export const HOVER_BOOST = 5;

// ---------- malhas ----------

class MeshBuilder {
  private p: number[] = [];
  private n: number[] = [];

  tri(a: number[], b: number[], c: number[], na: number[], nb = na, nc = na) {
    this.p.push(...a, ...b, ...c);
    this.n.push(...na, ...nb, ...nc);
  }

  quad(a: number[], b: number[], c: number[], d: number[], n: number[]) {
    this.tri(a, b, c, n);
    this.tri(a, c, d, n);
  }

  build(): Mesh {
    return { positions: new Float32Array(this.p), normals: new Float32Array(this.n) };
  }
}

type P2 = [number, number];

const signedArea = (pts: P2[]) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
};

/** Polígono (estrela em torno da origem) extrudado em Z: tampas frontal e traseira e laterais planas. */
export function extrudePolygon(outline: P2[], thickness: number): Mesh {
  const b = new MeshBuilder();
  const pts = signedArea(outline) >= 0 ? outline : [...outline].reverse();
  const h = thickness / 2;
  const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length;
  const cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    b.tri([cx, cy, h], [x1, y1, h], [x2, y2, h], [0, 0, 1]);
    b.tri([cx, cy, -h], [x2, y2, -h], [x1, y1, -h], [0, 0, -1]);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    // contorno anti-horário: a normal para fora é (dy, -dx)
    b.quad([x1, y1, h], [x1, y1, -h], [x2, y2, -h], [x2, y2, h], [dy / len, -dx / len, 0]);
  }
  return b.build();
}

/** Perfil dos dentes em volta da origem: cada dente é um trapézio, com o fundo entre eles em arco. */
export function toothOutline(teeth: number, pitch: number): P2[] {
  const root = pitch - MODULE * 0.7;
  const tip = pitch + MODULE * 0.55;
  const step = (2 * Math.PI) / teeth;
  const out: P2[] = [];
  const at = (r: number, a: number): P2 => [Math.cos(a) * r, Math.sin(a) * r];
  for (let k = 0; k < teeth; k++) {
    const c = k * step;
    out.push(
      at(root, c - 0.3 * step),
      at(tip, c - 0.17 * step),
      at(tip, c + 0.17 * step),
      at(root, c + 0.3 * step),
    );
    out.push(at(root, c + 0.5 * step));
  }
  return out;
}

/** Aro dentado: a borda externa com dentes e um furo redondo, com a mesma espessura. */
export function toothedRing(teeth: number, pitch: number, innerRadius: number, thickness: number): Mesh {
  const b = new MeshBuilder();
  const outer = toothOutline(teeth, pitch);
  const h = thickness / 2;
  const inner = outer.map(([x, y]): P2 => {
    const r = Math.hypot(x, y) || 1;
    return [(x / r) * innerRadius, (y / r) * innerRadius];
  });
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox1, oy1] = outer[i]!;
    const [ox2, oy2] = outer[j]!;
    const [ix1, iy1] = inner[i]!;
    const [ix2, iy2] = inner[j]!;
    b.quad([ox1, oy1, h], [ox2, oy2, h], [ix2, iy2, h], [ix1, iy1, h], [0, 0, 1]);
    b.quad([ox1, oy1, -h], [ix1, iy1, -h], [ix2, iy2, -h], [ox2, oy2, -h], [0, 0, -1]);
    const dx = ox2 - ox1;
    const dy = oy2 - oy1;
    const len = Math.hypot(dx, dy) || 1;
    b.quad([ox1, oy1, h], [ox1, oy1, -h], [ox2, oy2, -h], [ox2, oy2, h], [dy / len, -dx / len, 0]);
    // parede do furo: a normal aponta para o centro
    const m = [(ix1 + ix2) / 2, (iy1 + iy2) / 2];
    const ml = Math.hypot(m[0]!, m[1]!) || 1;
    b.quad([ix1, iy1, h], [ix1, iy1, -h], [ix2, iy2, -h], [ix2, iy2, h], [-m[0]! / ml, -m[1]! / ml, 0]);
  }
  return b.build();
}

/** Barra reta do centro para fora (um raio da roda), com `from` e `to` medidos a partir do centro. */
export function spokeMesh(
  angleRad: number,
  from: number,
  to: number,
  width: number,
  thickness: number,
): Mesh {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const hw = width / 2;
  const corner = (r: number, w: number): P2 => [c * r - s * w, s * r + c * w];
  return extrudePolygon(
    [corner(from, -hw), corner(to, -hw), corner(to, hw), corner(from, hw)],
    thickness,
  );
}

/** Disco (cubo da roda): polígono regular extrudado. */
export function discMesh(radius: number, thickness: number, segments = 28): Mesh {
  const pts: P2[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return extrudePolygon(pts, thickness);
}

function mergeMeshes(meshes: Mesh[]): Mesh {
  const total = meshes.reduce((s, m) => s + m.positions.length, 0);
  const positions = new Float32Array(total);
  const normals = new Float32Array(total);
  let off = 0;
  for (const m of meshes) {
    positions.set(m.positions, off);
    normals.set(m.normals, off);
    off += m.positions.length;
  }
  return { positions, normals };
}

/** Roda completa: aro com dentes, cubo e raios. */
export function gearMesh(spec: Pick<GearSpec, 'teeth' | 'pitch'>, thickness = 38): Mesh {
  const root = spec.pitch - MODULE * 0.7;
  const rim = Math.max(10, root * 0.2);
  const hub = Math.max(14, root * 0.2);
  const spokeCount = spec.teeth >= 16 ? 6 : spec.teeth >= 9 ? 5 : 4;
  const parts = [
    toothedRing(spec.teeth, spec.pitch, root - rim, thickness),
    discMesh(hub, thickness * 1.3),
  ];
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2 + Math.PI / 2;
    parts.push(spokeMesh(a, hub * 0.6, root - rim + 2, Math.max(8, root * 0.09), thickness * 0.8));
  }
  return mergeMeshes(parts);
}

/** Ponteiro em formato de lança, apontando para +Y, com um pedaço de cauda do outro lado do eixo. */
export function handMesh(length: number, width: number, tail: number, thickness: number): Mesh {
  const w = width / 2;
  return extrudePolygon(
    [
      [-w * 0.55, -tail],
      [w * 0.55, -tail],
      [w, length * 0.55],
      [0, length],
      [-w, length * 0.55],
    ],
    thickness,
  );
}

/** Esferoide achatado (peso do pêndulo): esfera com o eixo Z encolhido. */
function lensMesh(radius: number, flat = 0.42): Mesh {
  const base = sphereMesh(radius, 24, 16);
  const positions = new Float32Array(base.positions);
  const normals = new Float32Array(base.normals);
  for (let i = 2; i < positions.length; i += 3) {
    positions[i] = positions[i]! * flat;
    normals[i] = normals[i]! / flat;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!) || 1;
    normals[i] = normals[i]! / l;
    normals[i + 1] = normals[i + 1]! / l;
    normals[i + 2] = normals[i + 2]! / l;
  }
  return { positions, normals };
}

// ---------- peças ----------

export type GearMotion =
  | { type: 'static'; rotate?: number }
  | { type: 'gear'; gear: GearSpec }
  | { type: 'hour' }
  | { type: 'minute' }
  | { type: 'pendulum' };

export interface GearPart {
  id: string;
  mesh: Mesh;
  /** posição fixa na arte (centro da peça), em coordenadas do modelo (Y para cima) */
  at: [number, number, number];
  motion: GearMotion;
}

/** Marcas das 12 horas na roda grande: pinos curtos em volta, parados enquanto a roda gira. */
const TICK_RADIUS = 122;

export function buildGears(): GearPart[] {
  const parts: GearPart[] = [];
  const main = GEARS[0]!;

  // o pêndulo vai por trás: haste e peso
  const pivotAt: [number, number, number] = [PENDULUM.pivot.x, -PENDULUM.pivot.y, -26];
  parts.push({
    id: 'pendulum-rod',
    mesh: cylinderMesh(4.5, -PENDULUM.length, 0),
    at: pivotAt,
    motion: { type: 'pendulum' },
  });
  parts.push({
    id: 'pendulum-bob',
    mesh: lensMesh(PENDULUM.bobRadius),
    at: [PENDULUM.pivot.x, -PENDULUM.pivot.y - PENDULUM.length, -26],
    motion: { type: 'pendulum' },
  });

  for (const gear of GEARS) {
    parts.push({
      id: `gear-${gear.id}`,
      mesh: gearMesh(gear),
      at: [gear.x, -gear.y, 0],
      motion: { type: 'gear', gear },
    });
    // pino no eixo
    parts.push({
      id: `pin-${gear.id}`,
      mesh: sphereMesh(gear.id === 'main' ? 17 : 12),
      at: [gear.x, -gear.y, 28],
      motion: { type: 'static' },
    });
  }

  const tick = extrudePolygon(
    [
      [-3.5, -9],
      [3.5, -9],
      [3.5, 9],
      [-3.5, 9],
    ],
    7,
  );
  for (let h = 0; h < 12; h++) {
    const a = toRad(h * 30);
    const long = h % 3 === 0;
    parts.push({
      id: `tick-${h}`,
      mesh: long
        ? extrudePolygon(
            [
              [-4.5, -13],
              [4.5, -13],
              [4.5, 13],
              [-4.5, 13],
            ],
            8,
          )
        : tick,
      // a marca acompanha o raio: gira com o ângulo da hora
      at: [main.x + Math.sin(a) * TICK_RADIUS, -main.y + Math.cos(a) * TICK_RADIUS, 22],
      motion: { type: 'static', rotate: h * 30 },
    });
  }

  // ponteiros: por cima da roda, no centro
  parts.push({
    id: 'hand-hour',
    mesh: handMesh(88, 15, 18, 8),
    at: [main.x, -main.y, 36],
    motion: { type: 'hour' },
  });
  parts.push({
    id: 'hand-minute',
    mesh: handMesh(132, 11, 22, 8),
    at: [main.x, -main.y, 46],
    motion: { type: 'minute' },
  });
  parts.push({
    id: 'hand-cap',
    mesh: sphereMesh(11),
    at: [main.x, -main.y, 54],
    motion: { type: 'static' },
  });
  return parts;
}

// ---------- movimento ----------

/** Ângulos dos ponteiros (graus, sentido horário a partir das 12) para uma hora local. */
export function handAngles(date: Date): { hour: number; minute: number } {
  const m = date.getMinutes() + date.getSeconds() / 60;
  return { hour: ((date.getHours() % 12) + m / 60) * 30, minute: m * 6 };
}

/** Balanço do pêndulo (graus) no instante `t` em segundos. */
export function swingAngle(t: number): number {
  return PENDULUM.amplitude * Math.sin((2 * Math.PI * t) / PENDULUM.period);
}

/** Ângulo (graus, anti-horário) de uma roda, dado quanto a roda grande já girou. */
export function wheelAngle(gear: GearSpec, mainDeg: number): number {
  return gear.phase + gear.dir * gear.ratio * mainDeg;
}

/**
 * Quanto cada roda deveria estar fora de fase com a vizinha: soma das fases dos dentes no contato, em passos de
 * dente. Fica constante (0,5) se as rodas estão bem encaixadas; serve de teste para a geometria.
 */
export function toothPhaseSum(gear: GearSpec, mainDeg: number): number {
  const main = GEARS[0]!;
  const theta = Math.atan2(-(gear.y - main.y), gear.x - main.x);
  const f1 = ((theta - toRad(wheelAngle(main, mainDeg))) * main.teeth) / (2 * Math.PI);
  const f2 = ((theta + Math.PI - toRad(wheelAngle(gear, mainDeg))) * gear.teeth) / (2 * Math.PI);
  const sum = (f1 + f2) % 1;
  return sum < 0 ? sum + 1 : sum;
}

export interface GearPose {
  /** quanto a roda grande girou (graus) */
  wheel: number;
  /** balanço do pêndulo (graus) */
  swing: number;
  hour: number;
  minute: number;
}

/** Matriz de modelo da peça na pose dada: posição fixa e a rotação de Z da peça. */
export function partMatrix(part: GearPart, pose: GearPose): Mat4 {
  const [x, y, z] = part.at;
  const motion = part.motion;
  switch (motion.type) {
    case 'gear':
      return multiply(translate(x, y, z), rotZ(wheelAngle(motion.gear, pose.wheel)));
    case 'hour':
      return multiply(translate(x, y, z), rotZ(-pose.hour));
    case 'minute':
      return multiply(translate(x, y, z), rotZ(-pose.minute));
    case 'pendulum': {
      // gira em torno do pivô: leva o ponto ao pivô, gira e devolve
      const px = PENDULUM.pivot.x;
      const py = -PENDULUM.pivot.y;
      return multiply(
        translate(px, py, z),
        multiply(rotZ(pose.swing), multiply(translate(-px, -py, 0), translate(x, y, 0))),
      );
    }
    default:
      return multiply(translate(x, y, z), rotZ(-(motion.rotate ?? 0)));
  }
}

/**
 * A parede da esquerda recua para a direita (a viga em arco mostra isso): o plano das rodas gira em torno do eixo
 * vertical para ficar paralelo a ela, e o olho fica no centro da sala, à altura do horizonte pintado. Assim o lado
 * da direita fica mais longe e menor, as linhas horizontais convergem como as juntas das pedras, e a espessura
 * das rodas aparece do lado que olha para a sala.
 */
export const CAMERA = { yawDeg: 30 } as const;

/**
 * Ponto de fuga (px da arte) e distância até a parede. O x fica no centro do conjunto, que continua onde a pintura o
 * pôs; o y é a altura do horizonte pintado, de onde as linhas horizontais convergem. Quanto menor a distância, mais
 * forte a convergência (e mais o lado mais perto cresce e o mais longe encolhe).
 */
export const EYE = { x: GEARS_BOX.x + GEARS_BOX.w / 2, y: 1000, distance: 1800 } as const;

export function cameraMatrix(): Mat4 {
  const cx = GEARS_BOX.x + GEARS_BOX.w / 2;
  const cy = -(GEARS_BOX.y + GEARS_BOX.h / 2);
  return multiply(translate(cx, cy, 0), multiply(rotY(CAMERA.yawDeg), translate(-cx, -cy, 0)));
}
