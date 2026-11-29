/**
 * "Mapa de Dependências" de uma onda: quem depende de quem, o que já dá para fazer, quais tarefas
 * destravam mais trabalho (gargalos) e a sequência mais longa de tarefas encadeadas.
 *
 * Substitui o PERT/CPM: para uma pessoa só, que executa uma tarefa por vez, a folga de cada tarefa
 * não diz nada (o prazo é respondido em "Ritmo & Prazo"); o que ajuda é saber o que fazer primeiro
 * para não ficar travado. A geometria (colunas, linhas) fica no Frontend. Funções puras, sem banco.
 */

export interface MapTask {
  id: string;
  name: string;
  hours: number;
  isConcluded?: boolean;
  priority?: number;
  createdAt?: Date;
  packageName?: string;
}

export interface MapDependency {
  taskId: string;
  dependsOnTaskId: string;
}

export type MapTaskStatus = 'done' | 'ready' | 'blocked';

export interface MapNode {
  id: string;
  name: string;
  hours: number;
  status: MapTaskStatus;
  packageName?: string;
  /** tarefas abertas fora desta onda que ainda bloqueiam esta */
  externalBlockers: Array<{ id: string; name: string }>;
  /** tarefas abertas da onda que só começam depois desta (direta ou indiretamente) */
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
  /** até 3 tarefas abertas que mais liberam horas depois delas */
  bottlenecks: Array<{ id: string; name: string; unlocksCount: number; unlocksHours: number }>;
  /** maior encadeamento de tarefas abertas (em horas); vazio se nada depende de nada */
  longestChain: { taskIds: string[]; hours: number };
  /** dependências que formavam ciclo e foram ignoradas */
  cycleEdges: number;
}

const round = (v: number) => Math.round(v * 10) / 10;

/** Ordem natural de desempate: prioridade, criação, nome. */
function compareTasks(a: MapTask, b: MapTask): number {
  const pa = a.priority ?? 3;
  const pb = b.priority ?? 3;
  if (pa !== pb) return pa - pb;
  const ca = a.createdAt ? a.createdAt.getTime() : 0;
  const cb = b.createdAt ? b.createdAt.getTime() : 0;
  if (ca !== cb) return ca - cb;
  return a.name.localeCompare(b.name);
}

/**
 * @param scope tarefas da onda
 * @param allTasks todas as tarefas do projeto (para achar bloqueios de fora da onda)
 */
export function buildDependencyMap(
  scope: MapTask[],
  allTasks: MapTask[],
  dependencies: MapDependency[],
): DependencyMap {
  const inScope = new Map(scope.map((t) => [t.id, t]));
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  for (const t of scope) byId.set(t.id, t);
  const isOpen = (id: string) => !byId.get(id)?.isConcluded;

  // Arestas internas (sem duplicatas) e bloqueios externos
  const edgeKeys = new Set<string>();
  const preds = new Map<string, string[]>();
  const succs = new Map<string, string[]>();
  const external = new Map<string, Array<{ id: string; name: string }>>();
  for (const d of dependencies) {
    const to = String(d.taskId);
    const from = String(d.dependsOnTaskId);
    if (!inScope.has(to) || from === to || !byId.has(from)) continue;
    if (!inScope.has(from)) {
      if (isOpen(from)) {
        const list = external.get(to) || [];
        if (!list.some((b) => b.id === from)) list.push({ id: from, name: byId.get(from)!.name });
        external.set(to, list);
      }
      continue;
    }
    const key = `${from}->${to}`;
    if (edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    preds.set(to, [...(preds.get(to) || []), from]);
    succs.set(from, [...(succs.get(from) || []), to]);
  }

  // Ordem topológica (Kahn); o que sobra está em ciclo e não entra nas contas de encadeamento
  const indegree = new Map(scope.map((t) => [t.id, (preds.get(t.id) || []).length]));
  const queue = scope.filter((t) => indegree.get(t.id) === 0).sort(compareTasks);
  const order: string[] = [];
  while (queue.length > 0) {
    const t = queue.shift()!;
    order.push(t.id);
    for (const s of succs.get(t.id) || []) {
      indegree.set(s, indegree.get(s)! - 1);
      if (indegree.get(s) === 0) {
        queue.push(inScope.get(s)!);
        queue.sort(compareTasks);
      }
    }
  }
  const ordered = new Set(order);
  const cyclic = new Set(scope.filter((t) => !ordered.has(t.id)).map((t) => t.id));
  const cycleEdges = [...edgeKeys].filter((k) => {
    const [from, to] = k.split('->');
    return cyclic.has(from) && cyclic.has(to);
  }).length;
  const acyclicPreds = (id: string) =>
    (preds.get(id) || []).filter((p) => !(cyclic.has(p) && cyclic.has(id)));

  // Estado: concluída, liberada (nenhuma predecessora aberta) ou bloqueada
  const statusOf = (t: MapTask): MapTaskStatus => {
    if (t.isConcluded) return 'done';
    const blockedInside = acyclicPreds(t.id).some(isOpen);
    return blockedInside || (external.get(t.id) || []).length > 0 ? 'blocked' : 'ready';
  };

  // O que cada tarefa aberta segura depois dela (descendentes abertos, sem repetir)
  const unlocks = (id: string) => {
    const seen = new Set<string>();
    const stack = [...(succs.get(id) || [])];
    while (stack.length > 0) {
      const s = stack.pop()!;
      if (seen.has(s) || s === id) continue;
      seen.add(s);
      stack.push(...(succs.get(s) || []));
    }
    const open = [...seen].filter(isOpen);
    return {
      count: open.length,
      hours: round(open.reduce((sum, s) => sum + inScope.get(s)!.hours, 0)),
    };
  };

  // Sequência mais longa (em horas) entre tarefas abertas encadeadas
  const best = new Map<string, { hours: number; prev: string | null }>();
  for (const id of order) {
    if (!isOpen(id)) continue;
    let prev: string | null = null;
    let prevHours = 0;
    for (const p of acyclicPreds(id)) {
      const candidate = best.get(p);
      if (candidate && candidate.hours > prevHours) {
        prevHours = candidate.hours;
        prev = p;
      }
    }
    best.set(id, { hours: prevHours + inScope.get(id)!.hours, prev });
  }
  let tail: string | null = null;
  let tailHours = 0;
  for (const [id, value] of best) {
    if (value.hours > tailHours) {
      tail = id;
      tailHours = value.hours;
    }
  }
  const chain: string[] = [];
  for (let cur = tail; cur; cur = best.get(cur)?.prev ?? null) chain.unshift(cur);
  // Uma tarefa sozinha não é "sequência": só mostramos quando há encadeamento
  const longestChain =
    chain.length >= 2 ? { taskIds: chain, hours: round(tailHours) } : { taskIds: [], hours: 0 };
  const chainEdges = new Set(
    longestChain.taskIds.slice(1).map((id, i) => `${longestChain.taskIds[i]}->${id}`),
  );
  const chainNodes = new Set(longestChain.taskIds);

  const nodeOrder = [
    ...order,
    ...scope
      .filter((t) => cyclic.has(t.id))
      .sort(compareTasks)
      .map((t) => t.id),
  ];
  const nodes: MapNode[] = nodeOrder.map((id) => {
    const t = inScope.get(id)!;
    const status = statusOf(t);
    const u = status === 'done' ? { count: 0, hours: 0 } : unlocks(id);
    return {
      id,
      name: t.name,
      hours: round(t.hours),
      status,
      ...(t.packageName ? { packageName: t.packageName } : {}),
      externalBlockers: status === 'done' ? [] : external.get(id) || [],
      unlocksCount: u.count,
      unlocksHours: u.hours,
      onLongestChain: chainNodes.has(id),
    };
  });

  const edges: MapEdge[] = [...edgeKeys].map((key) => {
    const [from, to] = key.split('->');
    return { from, to, onLongestChain: chainEdges.has(key) };
  });

  const bottlenecks = nodes
    .filter((n) => n.status !== 'done' && n.unlocksHours > 0)
    .sort((a, b) => b.unlocksHours - a.unlocksHours || b.unlocksCount - a.unlocksCount)
    .slice(0, 3)
    .map((n) => ({
      id: n.id,
      name: n.name,
      unlocksCount: n.unlocksCount,
      unlocksHours: n.unlocksHours,
    }));

  const open = nodes.filter((n) => n.status !== 'done');
  return {
    nodes,
    edges,
    totals: {
      tasks: nodes.length,
      doneTasks: nodes.length - open.length,
      openHours: round(open.reduce((sum, n) => sum + n.hours, 0)),
      readyCount: open.filter((n) => n.status === 'ready').length,
    },
    bottlenecks,
    longestChain,
    cycleEdges,
  };
}
