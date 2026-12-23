import type { ProgressSource } from './progress-sources';
import { SUGGESTION_TUNING, type SuggestionKind } from './suggestion.util';

/** O que a fusão lê de uma sugestão gravada. */
export interface FusableRow {
  kind: SuggestionKind;
  source: ProgressSource;
  taskId: string;
  startedAt: Date | null;
  endedAt: Date | null;
  observedFrom?: Date | null;
  confidence: number;
  reason: string;
}

/**
 * Junta o que várias fontes viram do mesmo trabalho (item 6): sessões da mesma tarefa que se sobrepõem. Passo e conclusão
 * ficam sozinhos. A ordem de entrada é mantida pela primeira sugestão de cada grupo.
 */
export function fuse<T extends FusableRow>(rows: readonly T[]): T[][] {
  const groups: T[][] = [];
  const open = new Map<string, { group: T[]; from: number; to: number }>();
  const sorted = [...rows].sort((a, b) => Number(a.startedAt ?? 0) - Number(b.startedAt ?? 0));
  for (const row of sorted) {
    if (row.kind !== 'session' || !row.startedAt || !row.endedAt) {
      groups.push([row]);
      continue;
    }
    const [from, to] = [row.startedAt.getTime(), row.endedAt.getTime()];
    const last = open.get(row.taskId);
    const fits =
      last &&
      from < last.to &&
      Math.max(to, last.to) - last.from <= SUGGESTION_TUNING.maxSessionHours * 3_600_000;
    if (fits) {
      last.group.push(row);
      last.to = Math.max(last.to, to);
      continue;
    }
    const group = [row];
    groups.push(group);
    open.set(row.taskId, { group, from, to });
  }
  const order = new Map(rows.map((row, index) => [row, index]));
  const first = (group: T[]) => Math.min(...group.map((row) => order.get(row) ?? 0));
  return groups.sort((a, b) => first(a) - first(b));
}

/**
 * O horário do grupo. Um começo estimado (o commit só marca o fim do trabalho) não passa por cima do que outra fonte viu
 * de fato; sozinho, ele vale.
 */
export function fusedRange(group: readonly FusableRow[]): { startedAt: Date; endedAt: Date } | null {
  const rows = group.filter((row) => row.startedAt && row.endedAt);
  if (!rows.length) return null;
  const seen = rows.some((row) => !row.observedFrom);
  const starts = rows.map((row) => Number(seen && row.observedFrom ? row.observedFrom : row.startedAt));
  return {
    startedAt: new Date(Math.min(...starts)),
    endedAt: new Date(Math.max(...rows.map((row) => Number(row.endedAt)))),
  };
}

/** Fontes que concordam somam certeza, sem nunca chegar a ela. */
export function fusedConfidence(group: readonly FusableRow[]): number {
  if (group.length === 1) return group[0].confidence;
  const bySource = new Map<string, number>();
  for (const { source, confidence } of group) {
    bySource.set(source, Math.max(bySource.get(source) ?? 0, confidence));
  }
  const doubt = [...bySource.values()].reduce((left, value) => left * (1 - value), 1);
  return Math.min(0.95, 1 - doubt);
}

/** Acrescentado ao motivo quando a fonte só conhece o fim do trabalho. */
export const ESTIMATED_START = '. Começo estimado';

/** O aviso de começo estimado sai quando outra fonte viu o começo de fato. */
export function fusedReason(group: readonly FusableRow[]): string {
  const seen = group.some((row) => !row.reason.endsWith(ESTIMATED_START));
  const reasons = group.map((row) => (seen ? row.reason.replace(ESTIMATED_START, '') : row.reason));
  return [...new Set(reasons)].join(' · ');
}
