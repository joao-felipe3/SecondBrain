// Esfera armilar (astrolábio) da Sala de Campanhas em 3D: geometria, câmera e movimento, sem WebGL aqui.
// Tudo em px da arte (3840 de largura), com o centro da esfera na origem; Y cresce para CIMA no modelo
// (a tela inverte no `project`). Quem desenha é `features/calendar/components/CalendarSphere.vue`.

export type Mat4 = Float32Array;

export const identity = (): Mat4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** a * b (colunas, como no WebGL): aplica b e depois a */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r]! * b[c * 4 + k]!;
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

export function rotX(deg: number): Mat4 {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

export function rotY(deg: number): Mat4 {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

export function rotZ(deg: number): Mat4 {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function translate(x: number, y: number, z: number): Mat4 {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

/** Aplica a matriz a um ponto (w = 1). */
export function transformPoint(m: Mat4, p: [number, number, number]): [number, number, number] {
  const [x, y, z] = p;
  return [
    m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
    m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
    m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
  ];
}

export interface Mesh {
  /** x, y, z por vértice (triângulos soltos) */
  positions: Float32Array;
  normals: Float32Array;
}

class MeshBuilder {
  private p: number[] = [];
  private n: number[] = [];

  tri(a: number[], b: number[], c: number[], na: number[], nb: number[], nc: number[]) {
    this.p.push(...a, ...b, ...c);
    this.n.push(...na, ...nb, ...nc);
  }

  quad(
    a: number[],
    b: number[],
    c: number[],
    d: number[],
    na: number[],
    nb: number[],
    nc: number[],
    nd: number[],
  ) {
    this.tri(a, b, c, na, nb, nc);
    this.tri(a, c, d, na, nc, nd);
  }

  build(): Mesh {
    return { positions: new Float32Array(this.p), normals: new Float32Array(this.n) };
  }
}

/**
 * Faixa de latão em volta do eixo Y: seção retangular (altura `h` para cada lado, espessura `t` na
 * radial), como os anéis da esfera. Faces planas na seção e lisas em volta (as normais acompanham o raio).
 */
export function ringBand(radius: number, h: number, t: number, segments = 96): Mesh {
  const b = new MeshBuilder();
  const outer = radius + t / 2;
  const inner = radius - t / 2;
  // [raio, y, normalRadial, normalY]
  const faces: Array<[[number, number], [number, number], [number, number]]> = [
    [
      [outer, -h],
      [outer, h],
      [1, 0],
    ],
    [
      [outer, h],
      [inner, h],
      [0, 1],
    ],
    [
      [inner, h],
      [inner, -h],
      [-1, 0],
    ],
    [
      [inner, -h],
      [outer, -h],
      [0, -1],
    ],
  ];
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    for (const [from, to, normal] of faces) {
      const v = (r: number, y: number, c: number, s: number) => [r * c, y, r * s];
      const nv = (c: number, s: number) => [normal[0] * c, normal[1], normal[0] * s];
      b.quad(
        v(from[0], from[1], c0, s0),
        v(to[0], to[1], c0, s0),
        v(to[0], to[1], c1, s1),
        v(from[0], from[1], c1, s1),
        nv(c0, s0),
        nv(c0, s0),
        nv(c1, s1),
        nv(c1, s1),
      );
    }
  }
  return b.build();
}

export function sphereMesh(radius: number, lon = 28, lat = 18): Mesh {
  const b = new MeshBuilder();
  const at = (i: number, j: number): [number[], number[]] => {
    const theta = (j / lat) * Math.PI;
    const phi = (i / lon) * Math.PI * 2;
    const n = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
    return [n.map((v) => v * radius), n];
  };
  for (let j = 0; j < lat; j++) {
    for (let i = 0; i < lon; i++) {
      const [p00, n00] = at(i, j);
      const [p10, n10] = at(i + 1, j);
      const [p11, n11] = at(i + 1, j + 1);
      const [p01, n01] = at(i, j + 1);
      b.quad(p00!, p01!, p11!, p10!, n00!, n01!, n11!, n10!);
    }
  }
  return b.build();
}

/** Cilindro em pé (eixo Y), de `y0` a `y1`, sem tampas (a haste é fina). */
export function cylinderMesh(radius: number, y0: number, y1: number, segments = 14): Mesh {
  const b = new MeshBuilder();
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    b.quad(
      [radius * c0, y0, radius * s0],
      [radius * c0, y1, radius * s0],
      [radius * c1, y1, radius * s1],
      [radius * c1, y0, radius * s1],
      [c0, 0, s0],
      [c0, 0, s0],
      [c1, 0, s1],
      [c1, 0, s1],
    );
  }
  return b.build();
}

export interface ArmillaryPart {
  id: string;
  mesh: Mesh;
  /** matriz fixa da peça dentro do conjunto (inclinação, posição) */
  local: Mat4;
  /** gira junto com o conjunto (anéis e globo) ou fica parada (haste e ponteira) */
  spins: boolean;
}

/** Posição da esfera na arte e raios medidos na pintura (px de 3840 de largura). */
export const ARMILLARY = {
  center: { x: 487, y: 1462 },
  /** raio do conjunto de anéis (meridianos) */
  radius: 178,
  equatorRadius: 198,
  rodTop: 1232,
  rodBottom: 1612,
} as const;

/**
 * Peças do conjunto, medidas na pintura. Um anel de latão tem o eixo em Y; `meridian(az)` o deita (eixo em X) e
 * o gira em volta da haste: az 0 é visto de lado (fino), az 90 de frente (círculo inteiro).
 */
export function buildArmillary(): ArmillaryPart[] {
  const parts: ArmillaryPart[] = [];
  const meridian = (az: number): Mat4 => multiply(rotY(az), rotZ(90));
  const add = (id: string, mesh: Mesh, local: Mat4, spins = true) =>
    parts.push({ id, mesh, local, spins });

  // equatorial: o maior, reto (a câmera por cima o faz parecer elipse), com as duas esferinhas nas pontas
  add('equator', ringBand(ARMILLARY.equatorRadius, 14, 10), identity());
  const knob = sphereMesh(13);
  add('knob-left', knob, translate(-ARMILLARY.equatorRadius, 0, 0));
  add('knob-right', knob, translate(ARMILLARY.equatorRadius, 0, 0));

  // três meridianos que se cruzam no eixo: o da frente e dois girados
  add('meridian-front', ringBand(ARMILLARY.radius, 14, 9), meridian(90));
  add('meridian-left', ringBand(ARMILLARY.radius - 5, 20, 9), meridian(38));
  add('meridian-right', ringBand(ARMILLARY.radius - 10, 12, 8), meridian(130));

  // eclíptica: faixa larga cruzando em diagonal
  add('ecliptic', ringBand(ARMILLARY.radius - 4, 24, 9), multiply(rotZ(-26), rotX(52)));

  // globo no centro
  add('globe', sphereMesh(46), identity());

  // haste e ponteira: não giram
  add(
    'rod',
    cylinderMesh(7, ARMILLARY.center.y - ARMILLARY.rodBottom, ARMILLARY.center.y - ARMILLARY.rodTop),
    identity(),
    false,
  );
  add('finial-ball', sphereMesh(17), translate(0, ARMILLARY.center.y - 1262, 0), false);
  add('finial-tip', sphereMesh(8), translate(0, ARMILLARY.center.y - 1240, 0), false);
  add('collar', sphereMesh(21), translate(0, ARMILLARY.center.y - 1290, 0), false);
  return parts;
}

/** Visão ortográfica de frente, de leve por cima (o equador aparece como elipse fina). */
export const CAMERA = { pitchDeg: 15 } as const;

export function cameraMatrix(): Mat4 {
  return rotX(CAMERA.pitchDeg);
}

/**
 * Projeta um ponto do modelo (centrado na esfera) para px da arte. Em tela Y cresce para baixo, então
 * o Y do modelo é invertido.
 */
export function projectToArt(model: Mat4, point: [number, number, number]) {
  const view = transformPoint(multiply(cameraMatrix(), model), point);
  return { x: ARMILLARY.center.x + view[0], y: ARMILLARY.center.y - view[1], depth: view[2] };
}

// ---------- movimento ----------

/** Ângulo (graus) em que o conjunto repousa, igual ao da pintura. */
export const REST_ANGLE = 0;

/** Duração do giro, em segundos, e quantas voltas ele dá antes de pousar. */
export const SPIN = { seconds: 3.2, turns: 3 } as const;

/**
 * Ângulo do conjunto no instante `t` (segundos desde o clique): arranca rápido e vai desacelerando, parando
 * exatamente no repouso (um número inteiro de voltas, então pousa igual à pintura). Curva `1 - (1-u)^3` (saída suave).
 */
export function spinAngle(t: number): number {
  const u = Math.min(1, Math.max(0, t / SPIN.seconds));
  const eased = 1 - Math.pow(1 - u, 3);
  return REST_ANGLE + eased * SPIN.turns * 360;
}

/** Velocidade angular (graus/s) no instante `t`, para sincronizar o som. */
export function spinSpeed(t: number): number {
  if (t >= SPIN.seconds) return 0;
  const u = Math.max(0, t / SPIN.seconds);
  return ((3 * Math.pow(1 - u, 2)) / SPIN.seconds) * SPIN.turns * 360;
}

export const spinFinished = (t: number): boolean => t >= SPIN.seconds;

/** Instantes (s) em que o conjunto passa por cada `step` graus: os estalos do som acompanham a rotação real. */
export function spinTickTimes(step = 40): number[] {
  const total = SPIN.turns * 360;
  const times: number[] = [];
  for (let a = step; a < total; a += step)
    times.push(SPIN.seconds * (1 - Math.pow(1 - a / total, 1 / 3)));
  return times;
}
