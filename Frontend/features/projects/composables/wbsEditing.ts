// Contas da WBS editada na página (sem tela): regra 8/80, edição da árvore, troca de filhos pela sugestão da IA
// e leitura do bloco JSON da resposta. Usado por `WBSPage.vue`.
import type { WBSNode } from '~/features/projects/components/sections/wbs-tree.types';

export interface WbsViolation {
  path: string;
  reason: string;
}

export interface WbsValidation {
  valid: boolean;
  violations: WbsViolation[];
}

const isLeaf = (node: WBSNode) => !node.children || node.children.length === 0;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** Regra 8/80 nas folhas, com o caminho "Pai > Filho" de cada violação. */
export function validateWbsNodes(nodes: WBSNode[]): WbsValidation {
  const violations: WbsViolation[] = [];

  const check = (node: WBSNode, path: string[]) => {
    const current = [...path, node.name];
    if (isLeaf(node) && node.estimatedHours < 8) {
      violations.push({
        path: current.join(' > '),
        reason: `Muito pequeno: ${node.estimatedHours}h (mínimo 8h)`,
      });
    } else if (isLeaf(node) && node.estimatedHours > 80) {
      violations.push({
        path: current.join(' > '),
        reason: `Muito grande: ${node.estimatedHours}h (máximo 80h)`,
      });
    }
    node.children?.forEach((child) => check(child, current));
  };

  nodes.forEach((node) => check(node, []));
  return { valid: violations.length === 0, violations };
}

/** Muda um campo do nó (no próprio objeto). Devolve false se o id não existe. */
export function updateNodeField(
  nodes: WBSNode[],
  nodeId: string | undefined,
  field: string,
  value: unknown,
) {
  for (const node of nodes) {
    if (node._id === nodeId) {
      Object.assign(node, { [field]: value });
      return true;
    }
    if (node.children && updateNodeField(node.children, nodeId, field, value)) return true;
  }
  return false;
}

/** Tira o nó (e o que há dentro dele) da árvore. */
export function removeNode(nodes: WBSNode[], nodeId: string | undefined): WBSNode[] {
  return nodes.filter((node) => {
    if (node._id === nodeId) return false;
    if (node.children && node.children.length > 0) node.children = removeNode(node.children, nodeId);
    return true;
  });
}

/** Põe um pacote novo (20h) como último filho do nó, um nível abaixo dele. Devolve false se o id não existe. */
export function addChildNode(nodes: WBSNode[], parentId: string | undefined): boolean {
  for (const node of nodes) {
    if (node._id === parentId) {
      const child: WBSNode = {
        _id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
        name: 'Novo pacote',
        description: '',
        level: (node.level || 0) + 1,
        estimatedHours: 20,
      };
      (node.children ??= []).push(child);
      return true;
    }
    if (node.children && addChildNode(node.children, parentId)) return true;
  }
  return false;
}

interface NodeInfo {
  node: WBSNode | null;
  parent: WBSNode | null;
  index: number;
}

function findWithParent(
  nodes: WBSNode[] | undefined,
  nodeId: string | undefined,
  parent: WBSNode | null = null,
): NodeInfo {
  for (let i = 0; i < (nodes?.length ?? 0); i++) {
    const node = nodes![i]!;
    if (node._id === nodeId) return { node, parent, index: i };
    const found = findWithParent(node.children, nodeId, node);
    if (found.node) return found;
  }
  return { node: null, parent: null, index: -1 };
}

/**
 * Arrastar um nó sobre outro: irmãos trocam de ordem (o arrastado entra antes do alvo); nós de pais diferentes
 * viram filhos do alvo. Trabalha numa cópia; devolve a árvore nova, ou null quando não há o que mover (ids
 * ausentes ou desconhecidos, ou alvo dentro do próprio nó arrastado).
 */
export function moveNode(
  nodes: WBSNode[],
  sourceId: string | undefined,
  targetId: string | undefined,
): WBSNode[] | null {
  if (!sourceId || !targetId) return null;

  const tree = clone(nodes);
  const source = findWithParent(tree, sourceId);
  const target = findWithParent(tree, targetId);
  if (!source.node || !target.node) return null;

  if (source.parent === target.parent) {
    const siblings = source.parent ? (source.parent.children ?? []) : tree;
    const [moved] = siblings.splice(source.index, 1);
    const at = siblings.findIndex((n) => n._id === targetId);
    if (at === -1) siblings.push(moved!);
    else siblings.splice(at, 0, moved!);
    return tree;
  }

  // Alvo dentro do próprio nó arrastado: não dá para mover um nó para dentro de si mesmo.
  if (findWithParent(source.node.children, targetId).node) return null;

  const rest = removeNode(tree, sourceId);
  const newTarget = findWithParent(rest, targetId).node!;
  source.node.level = (newTarget.level || 0) + 1;
  (newTarget.children ??= []).push(source.node);
  return rest;
}

/** Troca os filhos do nó alvo (comparado por identidade) pelos sugeridos, um nível abaixo dele. */
export function replaceChildren(nodes: WBSNode[], target: WBSNode, suggested: WBSNode[]): WBSNode[] {
  const children = suggested.map((child) => ({ ...child, level: target.level + 1 }));
  const replace = (list: WBSNode[]): WBSNode[] =>
    list.map((node) => {
      if (node === target) return { ...node, children };
      if (node.children && node.children.length > 0)
        return { ...node, children: replace(node.children) };
      return node;
    });
  return replace(nodes);
}

/** Lê o bloco ```json da sugestão da IA. Null quando não há bloco ou o JSON está quebrado. */
export function parseSuggestion(text: string): WBSNode[] | null {
  const match = text.match(/```json\s*([\s\S]*?)```/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]!);
  } catch (e) {
    console.error('Erro ao parsear sugestão JSON:', e);
    return null;
  }
}
