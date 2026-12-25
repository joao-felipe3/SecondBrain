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
  return Math.round(sumLeafHours(nodes) * 10) / 10;
}

function sumLeafHours(nodes: WBSNodeUI[]): number {
  let total = 0;
  for (const node of nodes) {
    if (!node.children || node.children.length === 0) {
      total += node.estimatedHours || 0;
    } else {
      total += sumLeafHours(node.children);
    }
  }
  return total;
}

/** Pacotes da resposta do servidor: em `nodes`, em `wbs` ou a própria resposta como lista. */
export function extractWbsNodes(
  response: { nodes?: WBSNodeUI[]; wbs?: WBSNodeUI[] } | WBSNodeUI[],
): WBSNodeUI[] {
  const nodes = Array.isArray(response) ? response : response.nodes || response.wbs || [];

  if (!Array.isArray(nodes)) {
    throw new Error('Resposta inválida da geração WBS');
  }

  return nodes;
}

// --- revisão do plano (Validação Total): recusar, desfazer, renomear e ajustar horas sem refazer a WBS -----------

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

/** Nó no caminho indicado (o último índice dentro da lista do pai). */
function nodeAt(nodes: WBSNodeUI[], path: NodePath): WBSNodeUI | undefined {
  const index = path[path.length - 1];
  if (index === undefined) return undefined;
  return listAt(nodes, path)?.[index];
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
  const removed = list.splice(index, 1)[0] ?? null;
  return { nodes: recomputeHours(next), removed };
}

export function renameAt(nodes: WBSNodeUI[], path: NodePath, name: string): WBSNodeUI[] {
  const clean = name.trim();
  if (!clean) return nodes;
  const next = copyTree(nodes);
  const target = nodeAt(next, path);
  if (!target) return nodes;
  target.name = clean;
  return next;
}

const roundHours = (value: number) => Math.round(value * 10) / 10;

/**
 * Ajusta as horas de um pacote folha (as entregas valem a soma dos filhos). Fora de 8/80 é aceito e fica marcado;
 * zero, negativo ou texto não mudam nada.
 */
export function setHoursAt(nodes: WBSNodeUI[], path: NodePath, hours: number): WBSNodeUI[] {
  const clean = roundHours(hours);
  if (!Number.isFinite(clean) || clean <= 0) return nodes;
  const next = copyTree(nodes);
  const target = nodeAt(next, path);
  if (!target || target.children?.length || target.estimatedHours === clean) return nodes;
  target.estimatedHours = clean;
  return recomputeHours(next);
}

/** A regra 8/80 nas folhas, como o servidor valida, para o aviso acompanhar a revisão. */
export function reviewValidation(nodes: WBSNodeUI[]): WBSValidation {
  const violations: WBSValidation['violations'] = [];
  const walk = (list: WBSNodeUI[]) => {
    for (const node of list) {
      if (node.children?.length) walk(node.children);
      else if (!isValidHours(node.estimatedHours))
        violations.push({ nodeName: node.name, hours: node.estimatedHours });
    }
  };
  walk(nodes);
  return { valid: violations.length === 0, violations };
}

/** Abaixo desta fração do orçamento o servidor avisa que sobra tempo (mesmo valor do Backend). */
const UNDER_BUDGET_RATIO = 0.9;

/** Refaz as contas do orçamento sobre a árvore revisada (o orçamento em si não muda). */
export function reviewBudget(nodes: WBSNodeUI[], previous: WBSBudgetValidation): WBSBudgetValidation {
  const budget = previous.budgetHours;
  const total = roundHours(sumHours(nodes));
  return {
    ...previous,
    totalLeafHours: total,
    overBudget: budget > 0 && total > budget,
    underBudget: budget > 0 && total < budget * UNDER_BUDGET_RATIO,
    deltaHours: roundHours(total - budget),
    utilizationPct: budget > 0 ? roundHours((total / budget) * 100) : 0,
  };
}

/** Devolve o pacote recusado ao lugar de onde saiu (índice limitado ao tamanho atual da lista). */
export function insertAt(nodes: WBSNodeUI[], path: NodePath, node: WBSNodeUI): WBSNodeUI[] {
  const next = copyTree(nodes);
  const list = listAt(next, path);
  if (!list) return nodes;
  const index = Math.min(path[path.length - 1] ?? 0, list.length);
  list.splice(index, 0, copyTree([node])[0]!);
  return recomputeHours(next);
}
