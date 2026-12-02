// Contas da WBS do planejador (sem tela): tipos dos pacotes, regra 8/80, contagem de folhas, soma de horas e a
// leitura da resposta do servidor. Usado por `useProjectPlanner` e por `ProjectPlannerDialog.vue`.

export interface WBSNodeUI {
  name: string;
  description?: string;
  level: number;
  estimatedHours: number;
  children?: WBSNodeUI[];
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
