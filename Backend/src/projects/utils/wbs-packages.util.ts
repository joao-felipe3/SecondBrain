/**
 * Pacotes de trabalho da WBS (nós folha, com o caminho "Entrega > Pacote") e leitura de texto vindo do banco ou da IA.
 * Funções puras do contexto de projetos; a rastreabilidade (RTM) as usa para medir a cobertura da jornada.
 * Vieram de `rtm-scope.util` na Fase 7 (B-02), para projetos não depender do módulo de rastreabilidade.
 */

export interface ScopePackage {
  id: string;
  name: string;
  path: string;
  estimatedHours: number;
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

/** Texto de um valor vindo do banco ou da IA (string, número ou ObjectId); qualquer outra coisa vira ''. */
export function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (value && typeof (value as { toHexString?: unknown }).toHexString === 'function') {
    return (value as { toHexString: () => string }).toHexString();
  }
  return '';
}
