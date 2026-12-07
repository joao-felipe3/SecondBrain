import { WBSNodeDto } from '../../dto/wbs.dto';
import { PlanDiff, PlanDiffAction } from '../../schemas/project-plan-review.schema';

/** Regra 8/80: pacote de trabalho entre 8h e 80h. */
export const MIN_PACKAGE_HOURS = 8;
export const MAX_PACKAGE_HOURS = 80;
/** Mudanças por revisão: poucas e escolhidas, para o usuário conseguir decidir. */
export const MAX_DIFFS = 8;

export interface ReviewPackage {
  id: string;
  name: string;
  path: string;
  deliverable: string;
  hours: number;
  doneHours: number;
  order: number;
}

const roundHalf = (v: number) => Math.round(v * 2) / 2;

/** Pacotes (folhas) com a entrega de cada um, a posição e as horas já feitas. */
export function reviewPackages(tree: WBSNodeDto[], doneByPackage: Map<string, number>): ReviewPackage[] {
  const out: ReviewPackage[] = [];
  for (const root of tree) {
    const walk = (node: WBSNodeDto, path: string[], siblingIndex: number) => {
      const here = [...path, node.name];
      if (node.children?.length) {
        node.children.forEach((child, i) => walk(child, here, i));
        return;
      }
      const id = node._id ? String(node._id) : '';
      if (!id) return;
      const hours = Number(node.estimatedHours) || 0;
      out.push({
        id,
        name: node.name,
        path: here.join(' > '),
        deliverable: root.name,
        hours,
        doneHours: roundHalf(Math.min(hours, doneByPackage.get(id) ?? 0)),
        order: siblingIndex + 1,
      });
    };
    walk(root, [], 0);
  }
  return out;
}

const norm = (text: string) => text.trim().toLowerCase();

/** Identidade de uma mudança, para não propor de novo o que o usuário já recusou. */
export function diffFingerprint(
  diff: Pick<PlanDiff, 'action' | 'packageId' | 'name' | 'parentName'>,
): string {
  return [diff.action, diff.packageId ?? '', norm(diff.name ?? ''), norm(diff.parentName ?? '')].join(
    '|',
  );
}

export interface RawDiff {
  action: PlanDiffAction;
  packageId?: string;
  name?: string;
  parentName?: string;
  hours?: number;
  position?: number;
  reason: string;
  evidence: string;
}

/**
 * Descarta o que a IA propôs de errado: pacote que não existe, horas fora da regra 8/80, entrega inventada, o último
 * pacote de uma entrega, o que o usuário já recusou antes e o que passa do limite por revisão.
 */
export function sanitizeDiffs(
  raw: RawDiff[],
  packages: ReviewPackage[],
  rejected: Set<string>,
): PlanDiff[] {
  const byId = new Map(packages.map((p) => [p.id, p]));
  const deliverables = new Set(packages.map((p) => norm(p.deliverable)));
  const perDeliverable = new Map<string, number>();
  for (const p of packages)
    perDeliverable.set(p.deliverable, (perDeliverable.get(p.deliverable) ?? 0) + 1);

  const okHours = (h: unknown): h is number =>
    typeof h === 'number' && h >= MIN_PACKAGE_HOURS && h <= MAX_PACKAGE_HOURS;
  const seen = new Set<string>();
  const out: PlanDiff[] = [];

  for (const d of raw) {
    if (out.length >= MAX_DIFFS) break;
    const target = d.packageId ? byId.get(d.packageId) : undefined;
    let valid = false;
    if (d.action === 'add') {
      valid = Boolean(d.name?.trim()) && okHours(d.hours) && deliverables.has(norm(d.parentName ?? ''));
    } else if (d.action === 'resize') {
      valid = Boolean(target) && okHours(d.hours) && roundHalf(d.hours) !== target?.hours;
    } else if (d.action === 'remove') {
      valid = Boolean(target) && (perDeliverable.get(target!.deliverable) ?? 0) > 1;
    } else if (d.action === 'reorder') {
      const size = target ? (perDeliverable.get(target.deliverable) ?? 0) : 0;
      valid =
        Boolean(target) &&
        Number.isInteger(d.position) &&
        (d.position as number) >= 1 &&
        (d.position as number) <= size &&
        d.position !== target?.order;
    }
    const clean: Omit<PlanDiff, 'id' | 'decision'> = {
      action: d.action,
      ...(d.packageId ? { packageId: d.packageId } : {}),
      ...(target ? { packageName: target.path } : {}),
      ...(target && d.action === 'resize' ? { fromHours: target.hours } : {}),
      ...(d.name ? { name: d.name.trim() } : {}),
      ...(d.parentName ? { parentName: d.parentName.trim() } : {}),
      ...(typeof d.hours === 'number' ? { hours: roundHalf(d.hours) } : {}),
      ...(typeof d.position === 'number' ? { position: d.position } : {}),
      reason: d.reason.trim(),
      evidence: d.evidence.trim(),
    };
    const key = diffFingerprint(clean);
    if (!valid || rejected.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...clean, id: `d${out.length + 1}`, decision: 'pending' });
  }
  return out;
}

export interface ApplyResult {
  tree: WBSNodeDto[];
  applied: string[];
  skipped: string[];
}

const cloneTree = (tree: WBSNodeDto[]): WBSNodeDto[] => JSON.parse(JSON.stringify(tree)) as WBSNodeDto[];

function findParentList(tree: WBSNodeDto[], id: string): { list: WBSNodeDto[]; index: number } | null {
  for (let i = 0; i < tree.length; i++) {
    if (String(tree[i]._id) === id) return { list: tree, index: i };
    const inner = tree[i].children ? findParentList(tree[i].children!, id) : null;
    if (inner) return inner;
  }
  return null;
}

/** Soma das folhas para cada nó intermediário (a árvore salva recalcula, mas a tela do plano usa isto antes). */
function recomputeHours(nodes: WBSNodeDto[]): void {
  for (const n of nodes) {
    if (n.children?.length) {
      recomputeHours(n.children);
      n.estimatedHours = n.children.reduce((s, c) => s + (Number(c.estimatedHours) || 0), 0);
    }
  }
}

/**
 * Aplica à árvore as mudanças aceitas. Cada uma é conferida de novo contra a árvore atual (o plano pode ter mudado
 * desde a revisão): a que não cabe mais é pulada, não quebra as outras. Devolve uma cópia; a original não muda.
 */
export function applyDiffs(original: WBSNodeDto[], diffs: PlanDiff[]): ApplyResult {
  const tree = cloneTree(original);
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const d of diffs) {
    let ok = false;
    if (d.action === 'add') {
      const parent = tree.find((n) => norm(n.name) === norm(d.parentName ?? ''));
      if (parent && d.name && typeof d.hours === 'number') {
        parent.children = parent.children ?? [];
        parent.children.push({
          name: d.name,
          description: d.reason,
          level: (parent.level ?? 1) + 1,
          estimatedHours: d.hours,
          order: parent.children.length + 1,
        });
        ok = true;
      }
    } else {
      const found = d.packageId ? findParentList(tree, d.packageId) : null;
      const node = found?.list[found.index];
      if (found && node && !node.children?.length) {
        if (d.action === 'resize' && typeof d.hours === 'number') {
          node.estimatedHours = d.hours;
          ok = true;
        } else if (d.action === 'remove' && found.list.length > 1) {
          found.list.splice(found.index, 1);
          found.list.forEach((n, i) => (n.order = i + 1));
          ok = true;
        } else if (
          d.action === 'reorder' &&
          d.position &&
          d.position >= 1 &&
          d.position <= found.list.length
        ) {
          found.list.splice(found.index, 1);
          found.list.splice(d.position - 1, 0, node);
          found.list.forEach((n, i) => (n.order = i + 1));
          ok = true;
        }
      }
    }
    (ok ? applied : skipped).push(d.id);
  }
  recomputeHours(tree);
  return { tree, applied, skipped };
}
