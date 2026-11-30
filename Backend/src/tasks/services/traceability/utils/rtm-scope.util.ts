/**
 * Rastreabilidade da jornada contra a WBS (escopo) e as ondas (andamento).
 *
 * No Rolling Wave só a onda atual e a seguinte têm tarefas; um item da jornada cujo pacote cai numa
 * onda distante NÃO é uma lacuna. Por isso:
 * - cobertura = item contemplado por pelo menos um pacote da WBS (dele ou de algum descendente);
 * - andamento = em que onda o pacote está e se já virou tarefas.
 * Funções puras, sem banco.
 */

export type JourneyScopeStatus =
  /** nenhum pacote da WBS contempla o item: lacuna real de escopo */
  | 'unscoped'
  /** no escopo, mas o pacote ainda não está em nenhuma onda (replanejar as ondas) */
  | 'unplanned'
  /** no escopo e planejado em onda futura, fora do horizonte (esperado no Rolling Wave) */
  | 'planned'
  /** a onda do pacote está no horizonte e ainda não foi detalhada em tarefas */
  | 'due'
  /** já tem tarefas (detalhado) e ainda não terminou */
  | 'in_progress'
  /** todas as tarefas concluídas e nada mais a detalhar */
  | 'done';

export interface ScopeRequirement {
  id: string;
  parentItemId?: string;
  wbsNodeIds?: string[];
  /** ids de tarefas vinculadas manualmente (modelo antigo); contam pelo pacote da tarefa */
  taskIds?: string[];
}

export interface ScopePackage {
  id: string;
  name: string;
  path: string;
  estimatedHours: number;
}

export interface ScopeWave {
  waveNumber: number;
  status: 'planned' | 'active' | 'completed';
  slices: Array<{ wbsNodeId: string; status: 'planned' | 'detailed'; hours?: number }>;
}

export interface ScopeTask {
  id: string;
  parentWbsNodeId?: string;
  isConcluded?: boolean;
}

export interface JourneyScope {
  status: JourneyScopeStatus;
  /** pacotes vinculados ao próprio item */
  ownPackageIds: string[];
  /** pacotes do item e dos descendentes (o que conta para escopo e andamento) */
  packageIds: string[];
  packageNames: string[];
  waveNumbers: number[];
  /** primeira onda com fatia ainda não detalhada */
  nextWave?: number;
  taskCount: number;
  doneCount: number;
}

/** Onda atual (ativa, ou a primeira não concluída) e a seguinte — mesma regra do detalhamento. */
export function horizonWaveNumbers(waves: ScopeWave[]): number[] {
  const sorted = [...waves].sort((a, b) => a.waveNumber - b.waveNumber);
  let current = sorted.findIndex((w) => w.status === 'active');
  if (current < 0) current = sorted.findIndex((w) => w.status !== 'completed');
  if (current < 0) return [];
  return sorted.slice(current, current + 2).map((w) => w.waveNumber);
}

/** Pacotes de trabalho = nós folha da WBS, com o caminho "Entrega > Pacote". */
export function wbsPackages(
  nodes: Array<{ id: string; name: string; parentId?: string | null; estimatedHours?: number }>,
): ScopePackage[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const hasChildren = new Set(nodes.filter((n) => n.parentId).map((n) => String(n.parentId)));
  const pathOf = (id: string): string => {
    const names: string[] = [];
    const seen = new Set<string>();
    let cur = byId.get(id);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      names.unshift(cur.name);
      cur = cur.parentId ? byId.get(String(cur.parentId)) : undefined;
    }
    return names.join(' > ');
  };
  return nodes
    .filter((n) => !hasChildren.has(n.id))
    .map((n) => ({
      id: n.id,
      name: n.name,
      path: pathOf(n.id),
      estimatedHours: Number(n.estimatedHours) || 0,
    }));
}

export function buildJourneyScope(input: {
  requirements: ScopeRequirement[];
  packages: ScopePackage[];
  waves: ScopeWave[];
  tasks: ScopeTask[];
}): Map<string, JourneyScope> {
  const { requirements, packages, waves, tasks } = input;
  const packageById = new Map(packages.map((p) => [p.id, p]));
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const horizon = new Set(horizonWaveNumbers(waves));

  // Pacotes próprios: vinculados ao item + pacote das tarefas vinculadas manualmente (legado)
  const ownPackages = new Map<string, Set<string>>();
  for (const req of requirements) {
    const own = new Set((req.wbsNodeIds || []).map(String).filter((id) => packageById.has(id)));
    for (const taskId of req.taskIds || []) {
      const pkg = taskById.get(String(taskId))?.parentWbsNodeId;
      if (pkg && packageById.has(String(pkg))) own.add(String(pkg));
    }
    ownPackages.set(req.id, own);
  }

  // Sobe pela hierarquia: objetivo/hábito/etapa herdam os pacotes dos filhos
  const children = new Map<string, string[]>();
  for (const req of requirements) {
    if (!req.parentItemId) continue;
    const list = children.get(String(req.parentItemId)) || [];
    list.push(req.id);
    children.set(String(req.parentItemId), list);
  }
  const rolled = new Map<string, Set<string>>();
  const rollUp = (id: string, visiting: Set<string>): Set<string> => {
    const cached = rolled.get(id);
    if (cached) return cached;
    const result = new Set(ownPackages.get(id) || []);
    if (!visiting.has(id)) {
      visiting.add(id);
      for (const childId of children.get(id) || []) {
        for (const pkg of rollUp(childId, visiting)) result.add(pkg);
      }
      visiting.delete(id);
    }
    rolled.set(id, result);
    return result;
  };

  const out = new Map<string, JourneyScope>();
  for (const req of requirements) {
    const packageIds = [...rollUp(req.id, new Set())];
    const pkgSet = new Set(packageIds);
    const pkgTasks = tasks.filter((t) => t.parentWbsNodeId && pkgSet.has(String(t.parentWbsNodeId)));
    const doneCount = pkgTasks.filter((t) => t.isConcluded).length;

    const waveNumbers = new Set<number>();
    let nextWave: number | undefined;
    for (const wave of waves) {
      for (const slice of wave.slices || []) {
        if (!pkgSet.has(String(slice.wbsNodeId))) continue;
        waveNumbers.add(wave.waveNumber);
        if (slice.status === 'planned' && (nextWave === undefined || wave.waveNumber < nextWave)) {
          nextWave = wave.waveNumber;
        }
      }
    }

    let status: JourneyScopeStatus;
    if (packageIds.length === 0) status = 'unscoped';
    else if (pkgTasks.length > 0 && doneCount === pkgTasks.length && nextWave === undefined) {
      status = 'done';
    } else if (pkgTasks.length > 0) status = 'in_progress';
    else if (nextWave !== undefined && horizon.has(nextWave)) status = 'due';
    else if (waveNumbers.size > 0) status = 'planned';
    else status = 'unplanned';

    out.set(req.id, {
      status,
      ownPackageIds: [...(ownPackages.get(req.id) || [])],
      packageIds,
      packageNames: packageIds.map((id) => packageById.get(id)?.name || id),
      waveNumbers: [...waveNumbers].sort((a, b) => a - b),
      ...(nextWave !== undefined ? { nextWave } : {}),
      taskCount: pkgTasks.length,
      doneCount,
    });
  }
  return out;
}

/** Cobertura de escopo: % dos itens contemplados por algum pacote da WBS. */
export function scopeCoverage(scope: Map<string, JourneyScope>): {
  coverage: number;
  unscoped: string[];
  due: string[];
} {
  const entries = [...scope.entries()];
  const unscoped = entries.filter(([, s]) => s.status === 'unscoped').map(([id]) => id);
  const due = entries.filter(([, s]) => s.status === 'due').map(([id]) => id);
  const coverage =
    entries.length > 0
      ? Math.round(((entries.length - unscoped.length) / entries.length) * 1000) / 10
      : 0;
  return { coverage, unscoped, due };
}

/** Texto de um valor vindo do banco ou da IA (string, número ou ObjectId); qualquer outra coisa vira ''. */
export function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (value && typeof (value as { toHexString?: unknown }).toHexString === 'function') {
    return (value as { toHexString: () => string }).toHexString();
  }
  return '';
}
