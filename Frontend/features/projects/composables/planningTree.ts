// Contas da WBS do planejador (sem tela): tipos dos pacotes, regra 8/80, contagem de folhas, soma de horas e a
// leitura da resposta do servidor. Usado por `useProjectPlanner` e por `ProjectPlannerDialog.vue`.

export interface WBSNodeUI {
  name: string;
  description?: string;
  level: number;
  estimatedHours: number;
  children?: WBSNodeUI[];
  /** Origem do pacote nos materiais enviados ("arquivo, p.N"), quando a IA usou materiais */
  sources?: string[];
}

export interface WBSValidation {
  valid: boolean;
  violations: { nodeName?: string; hours?: number; reason?: string }[];
}

export interface WBSBudgetValidation {
  budgetHours: number;
  totalLeafHours: number;
  overBudget: boolean;
  underBudget?: boolean;
  deltaHours: number;
  utilizationPct: number;
  weeklyHours?: number;
  weeksAvailable?: number;
}

/** Regra 8/80: um pacote de trabalho deve ter entre 8h e 80h. */
export function isValidHours(hours: number): boolean {
  return hours >= 8 && hours <= 80;
}

export function countLeaves(nodes: WBSNodeUI[]): number {
  let count = 0;
  for (const node of nodes) {
    if (!node.children || node.children.length === 0) {
      count++;
    } else {
      count += countLeaves(node.children);
    }
  }
  return count;
}

export function sumHours(nodes: WBSNodeUI[]): number {
  let total = 0;
  for (const node of nodes) {
    if (!node.children || node.children.length === 0) {
      total += node.estimatedHours || 0;
    } else {
      total += sumHours(node.children);
    }
  }
  return total;
}

/** Pacotes da resposta do servidor: em `nodes`, em `wbs` ou a própria resposta como lista. */
export function extractWbsNodes(responseData: any): WBSNodeUI[] {
  const nodes =
    responseData.nodes || responseData.wbs || (Array.isArray(responseData) ? responseData : []);

  if (!Array.isArray(nodes)) {
    throw new Error('Resposta inválida da geração WBS');
  }

  return nodes;
}

// --- revisão do plano (Validação Total): recusar, desfazer e renomear sem refazer a WBS -------------------------

/** Caminho de um pacote na árvore: índice em cada nível (`[1, 0]` = primeiro filho da segunda entrega). */
export type NodePath = number[];

const copyTree = (nodes: WBSNodeUI[]): WBSNodeUI[] => JSON.parse(JSON.stringify(nodes)) as WBSNodeUI[];

/** Nó intermediário vale a soma dos filhos (regra do prompt); folhas mantêm as horas. */
export function recomputeHours(nodes: WBSNodeUI[]): WBSNodeUI[] {
  for (const node of nodes) {
    if (node.children?.length) {
      recomputeHours(node.children);
      node.estimatedHours = node.children.reduce((sum, c) => sum + (c.estimatedHours || 0), 0);
    }
  }
  return nodes;
}

function listAt(nodes: WBSNodeUI[], path: NodePath): WBSNodeUI[] | null {
  let list = nodes;
  for (const index of path.slice(0, -1)) {
    const next = list[index]?.children;
    if (!next) return null;
    list = next;
  }
  return list;
}

/**
 * Tira o pacote (e o que há dentro dele). Não deixa uma entrega sem pacotes: para isso, recuse a entrega inteira.
 * `removed` vem nulo quando nada saiu.
 */
export function removeAt(
  nodes: WBSNodeUI[],
  path: NodePath,
): { nodes: WBSNodeUI[]; removed: WBSNodeUI | null } {
  const next = copyTree(nodes);
  const list = listAt(next, path);
  const index = path[path.length - 1];
  if (!list || index === undefined || !list[index]) return { nodes, removed: null };
  if (path.length > 1 && list.length === 1) return { nodes, removed: null };
  const [removed] = list.splice(index, 1);
  return { nodes: recomputeHours(next), removed };
}

export function renameAt(nodes: WBSNodeUI[], path: NodePath, name: string): WBSNodeUI[] {
  const clean = name.trim();
  if (!clean) return nodes;
  const next = copyTree(nodes);
  const target = listAt(next, path)?.[path[path.length - 1]];
  if (!target) return nodes;
  target.name = clean;
  return next;
}

/** Devolve o pacote recusado ao lugar de onde saiu (índice limitado ao tamanho atual da lista). */
export function insertAt(nodes: WBSNodeUI[], path: NodePath, node: WBSNodeUI): WBSNodeUI[] {
  const next = copyTree(nodes);
  const list = listAt(next, path);
  if (!list) return nodes;
  const index = Math.min(path[path.length - 1] ?? 0, list.length);
  list.splice(index, 0, copyTree([node])[0]);
  return recomputeHours(next);
}
