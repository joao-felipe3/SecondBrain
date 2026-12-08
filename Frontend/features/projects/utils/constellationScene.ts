/**
 * A constelação arcana do diálogo do agente, sem DOM: onde cada coisa fica e como cada etapa aparece.
 * As posições são (u, v, z): u e v em fração da tela (-1 a 1) na profundidade z, para a cena se ajustar a qualquer
 * proporção do diálogo.
 */
export type SkyColor = [number, number, number];

export interface SkyState {
  /** status da execução do agente, ou 'idle' antes de começar */
  status: string;
  steps: { id: string; status: string }[];
}

export interface ClusterMood {
  visible: boolean;
  color: SkyColor;
  alpha: number;
  /** pulsos de luz correndo pelas linhas e partículas atraídas */
  active: boolean;
}

export interface SkyMood {
  speed: number;
  /** o plano ficou pronto: as constelações se ligam entre si */
  linked: boolean;
  dust: SkyColor;
  clusters: ClusterMood[];
}

export interface Cluster {
  center: [number, number, number];
  glyph: number;
  /** nós, 3 valores por nó */
  nodes: number[];
  /** pares de índices de nós */
  edges: [number, number][];
}

export const SKY_RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ';

const GOLD: SkyColor = [1, 0.82, 0.3];
const CYAN: SkyColor = [0.4, 0.91, 0.98];
const AMBER: SkyColor = [0.98, 0.55, 0.22];
const VIOLET: SkyColor = [0.65, 0.55, 0.98];

/** onde fica cada uma das oito constelações: nas margens, para o texto do meio continuar legível */
const ANCHORS: [number, number, number][] = [
  [-0.8, 0.6, 0.5],
  [0.8, 0.56, -0.5],
  [-0.84, 0.02, -1],
  [0.84, -0.04, 0.8],
  [-0.78, -0.62, 0],
  [0.78, -0.64, -0.8],
  [-0.46, 0.84, -1.2],
  [0.46, -0.86, -1.2],
];

/** gerador com semente (mulberry32): o céu é sempre o mesmo e dá para testar */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pontos soltos: 6 valores por ponto (u, v, z, tamanho, fase, glifo). */
export function scatter(
  count: number,
  seed: number,
  size: [number, number],
  depth: [number, number],
): Float32Array {
  const random = seededRandom(seed);
  const out = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    out.set(
      [
        random() * 2.3 - 1.15,
        random() * 2.3 - 1.15,
        depth[0] + random() * (depth[1] - depth[0]),
        size[0] + random() * (size[1] - size[0]),
        random() * Math.PI * 2,
        Math.floor(random() * SKY_RUNES.length),
      ],
      i * 6,
    );
  }
  return out;
}

export function buildClusters(seed = 7): Cluster[] {
  const random = seededRandom(seed);
  return ANCHORS.map((center, index) => {
    const count = 5 + (index % 3);
    const nodes: number[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + random() * 0.7;
      const radius = 0.55 + random() * 0.45;
      nodes.push(
        center[0] + Math.cos(angle) * radius * 0.15,
        center[1] + Math.sin(angle) * radius * 0.2,
        center[2] + random() * 1.2 - 0.6,
      );
    }
    const edges: [number, number][] = [];
    for (let i = 0; i < count; i++) edges.push([i, (i + 1) % count]);
    edges.push([0, Math.floor(count / 2)]);
    return { center, glyph: (index * 3 + 2) % SKY_RUNES.length, nodes, edges };
  });
}

function clusterMood(status: string | undefined): ClusterMood {
  const base = { visible: true, active: false };
  switch (status) {
    case 'running':
      return { ...base, color: CYAN, alpha: 1, active: true };
    case 'done':
      return { ...base, color: GOLD, alpha: 0.9 };
    case 'needs_attention':
    case 'failed':
      return { ...base, color: AMBER, alpha: 0.9 };
    case 'skipped':
      return { visible: false, color: VIOLET, alpha: 0, active: false };
    default:
      return { ...base, color: VIOLET, alpha: 0.28 };
  }
}

const STOPPED = ['needs_attention', 'budget_exhausted', 'interrupted', 'failed', 'discarded'];

export function skyMood(state: SkyState): SkyMood {
  const linked = state.status === 'ready' || state.status === 'approved';
  const stopped = STOPPED.includes(state.status);
  const speed = state.status === 'running' ? 1.8 : stopped ? 0.25 : linked ? 0.9 : 0.7;
  const clusters = ANCHORS.map((_, i) => {
    if (state.status === 'idle') return clusterMood(undefined);
    const step = state.steps[i];
    return step ? clusterMood(step.status) : clusterMood('skipped');
  });
  return { speed, linked, dust: stopped ? AMBER : linked ? GOLD : VIOLET, clusters };
}
