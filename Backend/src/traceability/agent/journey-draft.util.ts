/**
 * A jornada contra o rascunho do agente: a WBS ainda não foi salva, então os pacotes são identificados pelo caminho
 * "Entrega > Pacote". Funções puras, sem banco.
 */
import type { WBSNodeDto } from '../../projects/dto/wbs.dto';
import { getLeafNodesWithPaths } from '../../projects/services/wbs/utils/wbs-helpers.util';
import type { ScopePackage } from '../../projects/utils/wbs-packages.util';
import type { JourneyKind } from '../schemas/requirement.schema';
import { normalizeKind, type JourneyRecord } from '../services/utils/rtm.utils';
import { buildJourneyScope } from '../services/utils/rtm-scope.util';

export interface DraftJourneyItem {
  id: string;
  description: string;
  kind: JourneyKind;
  parentItemId?: string;
}

export interface JourneyLink {
  packagePath: string;
  packageName: string;
  itemId: string;
  item: string;
}

export interface JourneyStepOutput {
  links: JourneyLink[];
  /** nomes dos pacotes que não servem a nenhum item */
  orphans: string[];
  /** itens (próprios ou pelos filhos) sem nenhum pacote */
  uncovered: string[];
  totalPackages: number;
  totalItems: number;
}

export function toJourneyItems(records: JourneyRecord[]): DraftJourneyItem[] {
  return records.map((r) => ({
    id: String(r._id),
    description: String(r.description ?? ''),
    kind: normalizeKind(r.kind || r.type),
    ...(r.parentItemId ? { parentItemId: String(r.parentItemId) } : {}),
  }));
}

export function draftPackages(nodes: WBSNodeDto[]): ScopePackage[] {
  return getLeafNodesWithPaths(nodes).map(({ node, path }) => ({
    id: path,
    name: node.name,
    path,
    estimatedHours: Number(node.estimatedHours) || 0,
  }));
}

/** Os pacotes de cada item: os vinculados a ele mais os herdados dos filhos (mesma regra da tela). */
export function packagesByItem(
  items: DraftJourneyItem[],
  packages: ScopePackage[],
  links: JourneyLink[],
): Map<string, string[]> {
  const scope = buildJourneyScope({
    requirements: items.map((item) => ({
      id: item.id,
      parentItemId: item.parentItemId,
      wbsNodeIds: links.filter((l) => l.itemId === item.id).map((l) => l.packagePath),
    })),
    packages,
    waves: [],
    tasks: [],
  });
  return new Map(items.map((item) => [item.id, scope.get(item.id)?.packageIds ?? []]));
}
