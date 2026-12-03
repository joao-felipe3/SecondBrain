// "Mapa de Dependências" (dados de GET /projects/:id/dependency-map; ver dependency-map.util.ts no
// Backend). O backend decide o significado (liberada, bloqueada, gargalos, sequência mais longa);
// aqui fica só a geometria: colunas da esquerda para a direita, sem motor de layout.

export type MapTaskStatus = 'done' | 'ready' | 'blocked';

export interface MapNode {
  id: string;
  name: string;
  hours: number;
  status: MapTaskStatus;
  packageName?: string;
  externalBlockers: Array<{ id: string; name: string }>;
  unlocksCount: number;
  unlocksHours: number;
  onLongestChain: boolean;
}

export interface MapEdge {
  from: string;
  to: string;
  onLongestChain: boolean;
}

export interface DependencyMap {
  nodes: MapNode[];
  edges: MapEdge[];
  totals: { tasks: number; doneTasks: number; openHours: number; readyCount: number };
  bottlenecks: Array<{ id: string; name: string; unlocksCount: number; unlocksHours: number }>;
  longestChain: { taskIds: string[]; hours: number };
  cycleEdges: number;
}

export interface DependencyMapWave {
  waveNumber: number | null;
  label: string;
  status: 'planned' | 'active' | 'completed' | null;
  isCurrent: boolean;
  map: DependencyMap;
}

export interface DependencyMapOverview {
  waves: DependencyMapWave[];
  defaultWave: number | null;
}

export const CARD_WIDTH = 220;
export const CARD_HEIGHT = 78;
const GAP_X = 64;
const GAP_Y = 14;
const PAD = 12;

export interface PlacedNode extends MapNode {
  x: number;
  y: number;
  column: number;
}

export interface PlacedEdge extends MapEdge {
  d: string;
}

export interface MapLayout {
  nodes: PlacedNode[];
  edges: PlacedEdge[];
  columns: number;
  width: number;
  height: number;
}

/**
 * Coluna = 1 + a coluna mais à direita entre as predecessoras (a 1ª coluna é o que não depende de
 * nada visível). Dentro da coluna, cada tarefa fica perto da altura média das predecessoras, o que
 * reduz cruzamentos. A ordem dos nós vem topológica do backend; aresta "para trás" (ciclo) é ignorada.
 */
export function layoutDependencyMap(nodes: MapNode[], edges: MapEdge[]): MapLayout {
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const visibleEdges = edges.filter((e) => index.has(e.from) && index.has(e.to));
  const preds = new Map<string, string[]>();
  for (const e of visibleEdges) {
    if (index.get(e.from)! >= index.get(e.to)!) continue;
    preds.set(e.to, [...(preds.get(e.to) || []), e.from]);
  }

  const column = new Map<string, number>();
  for (const n of nodes) {
    const ps = preds.get(n.id) || [];
    column.set(n.id, ps.length ? Math.max(...ps.map((p) => column.get(p) ?? 0)) + 1 : 0);
  }
  const columns = nodes.length ? Math.max(...column.values()) + 1 : 0;

  const rowOf = new Map<string, number>();
  const byColumn: string[][] = Array.from({ length: columns }, () => []);
  for (const n of nodes) byColumn[column.get(n.id)!]!.push(n.id);
  for (const ids of byColumn) {
    const anchor = (id: string) => {
      const ps = (preds.get(id) || []).filter((p) => rowOf.has(p));
      return ps.length
        ? ps.reduce((s, p) => s + rowOf.get(p)!, 0) / ps.length
        : Number.POSITIVE_INFINITY;
    };
    const sorted = [...ids].sort((a, b) => {
      const da = anchor(a);
      const db = anchor(b);
      if (da !== db) return da - db;
      return index.get(a)! - index.get(b)!;
    });
    sorted.forEach((id, row) => rowOf.set(id, row));
  }

  const placed: PlacedNode[] = nodes.map((n) => ({
    ...n,
    column: column.get(n.id)!,
    x: PAD + column.get(n.id)! * (CARD_WIDTH + GAP_X),
    y: PAD + rowOf.get(n.id)! * (CARD_HEIGHT + GAP_Y),
  }));
  const at = new Map(placed.map((n) => [n.id, n]));

  const placedEdges: PlacedEdge[] = visibleEdges.map((e) => {
    const a = at.get(e.from)!;
    const b = at.get(e.to)!;
    const x1 = a.x + CARD_WIDTH;
    const y1 = a.y + CARD_HEIGHT / 2;
    const x2 = b.x;
    const y2 = b.y + CARD_HEIGHT / 2;
    // Para a frente: curva em S; para trás (ciclo): laço por baixo das colunas
    if (x2 > x1) {
      const c = Math.max(24, (x2 - x1) / 2);
      return { ...e, d: `M ${x1} ${y1} C ${x1 + c} ${y1}, ${x2 - c} ${y2}, ${x2} ${y2}` };
    }
    const drop = Math.max(y1, y2) + CARD_HEIGHT;
    return { ...e, d: `M ${x1} ${y1} C ${x1 + 40} ${drop}, ${x2 - 40} ${drop}, ${x2} ${y2}` };
  });

  const maxRows = Math.max(0, ...byColumn.map((ids) => ids.length));
  return {
    nodes: placed,
    edges: placedEdges,
    columns,
    width: PAD * 2 + columns * CARD_WIDTH + Math.max(0, columns - 1) * GAP_X,
    height: PAD * 2 + maxRows * CARD_HEIGHT + Math.max(0, maxRows - 1) * GAP_Y,
  };
}

/** Tarefas visíveis: concluídas só quando pedidas (ou quando a onda inteira já foi concluída). */
export function visibleNodes(map: DependencyMap, showDone: boolean): MapNode[] {
  const allDone = map.nodes.length > 0 && map.nodes.every((n) => n.status === 'done');
  return showDone || allDone ? map.nodes : map.nodes.filter((n) => n.status !== 'done');
}

/** Ancestrais e descendentes de uma tarefa (para destacar o caminho ao clicar). */
export function relatedIds(id: string, edges: MapEdge[]): Set<string> {
  const walk = (start: string, next: (e: MapEdge) => [string, string]) => {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const e of edges) {
        const [from, to] = next(e);
        if (from === cur && !seen.has(to)) {
          seen.add(to);
          stack.push(to);
        }
      }
    }
    return seen;
  };
  return new Set([id, ...walk(id, (e) => [e.from, e.to]), ...walk(id, (e) => [e.to, e.from])]);
}

export const formatHours = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')}h`;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function statusLabel(status: MapTaskStatus): string {
  if (status === 'done') return 'Concluída';
  if (status === 'ready') return 'Liberada';
  return 'Esperando';
}

/** "Libera 3 tarefas (5h)" / "Não trava nada" */
export function unlocksText(node: Pick<MapNode, 'unlocksCount' | 'unlocksHours' | 'status'>): string {
  if (node.status === 'done') return 'Já concluída';
  if (node.unlocksCount === 0) return 'Nenhuma tarefa da onda depende dela';
  return `Libera ${plural(node.unlocksCount, 'tarefa', 'tarefas')} (${formatHours(node.unlocksHours)})`;
}
