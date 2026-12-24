/**
 * Retrato de uma tarefa no momento do evento: objeto puro, nunca o documento Mongoose (Fase 7, item 1). Um documento
 * no evento deixava o ouvinte mexer no banco pelo documento, e o campo lido dependia de getters do Mongoose; o retrato
 * também pode ser gravado como está (falhas de ouvinte, Redis).
 *
 * Os campos com tipo são os que os ouvintes leem hoje; o resto da tarefa vem junto, sem tipo.
 */
export interface TaskSnapshot {
  readonly _id: unknown;
  readonly name?: string;
  readonly project?: unknown;
  readonly status?: string;
  readonly isConcluded?: boolean;
  readonly priority?: number;
  readonly difficult?: number;
  readonly pomodorosPlanned?: number;
  readonly pomodorosDid?: number;
  readonly deadline?: Date;
  readonly milestoneId?: unknown;
  readonly waveId?: unknown;
  readonly recurringRule?: unknown;
  readonly repeat?: unknown;
  readonly parentRecurringId?: unknown;
  readonly [field: string]: unknown;
}

type WithToObject = { toObject?: (options?: Record<string, unknown>) => Record<string, unknown> };

/** Copia um documento Mongoose (ou um objeto já simples) para um retrato puro, com referências como ids. */
export function snapshotOf<T extends object = Record<string, unknown>>(source: unknown): T {
  if (!source || typeof source !== 'object') return {} as T;
  const doc = source as WithToObject;
  if (typeof doc.toObject === 'function') {
    return doc.toObject({ depopulate: true, virtuals: false, getters: false }) as T;
  }
  return { ...(source as Record<string, unknown>) } as T;
}

export const taskSnapshotOf = (task: unknown): TaskSnapshot => snapshotOf<TaskSnapshot>(task);

/** Id do Mongo (ObjectId ou texto) como texto; vazio quando não há. */
export function idText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return (value as { toString(): string }).toString();
}
