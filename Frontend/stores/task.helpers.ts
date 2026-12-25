import { isAbortError } from '~/composables/api/http';
import type { Task } from '~/models/Task';

/** Auxiliares puros da store de tarefas (sem estado). */

export function isRecurringTemplate(task: Partial<Task> | null | undefined): boolean {
  // Template recorrente: possui recurringRule, mas NÃO é uma ocorrência.
  // O backend cria template (isRecurringInstance: false) + ocorrência (isRecurringInstance: true).
  // O template não deve aparecer no Kanban para não duplicar papers.
  return Boolean(task?.recurringRule) && task?.isRecurringInstance === false && !task?.parentRecurringId;
}

export function cleanPayload<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => cleanPayload(v)).filter((v) => v !== null && v !== undefined) as T;
  }

  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      if (v === null || v === undefined) continue;
      out[key] = cleanPayload(v);
    }
    return out as T;
  }

  return value;
}

/** `null` diz ao servidor "sem prazo"; o `cleanPayload` o tiraria, e a tarefa nasceria com a data de hoje. */
export function keepUndated(task: Partial<Task>, payload: { deadline?: unknown }): void {
  if (task.deadline === null) payload.deadline = null;
}

export const isRequestAborted = (error: unknown) => isAbortError(error);

export const taskKey = (task: Partial<Task>) => String(task?._id ?? task?.id ?? '');

/**
 * A API de tarefas devolve o identificador como `id`; a tela usa `_id` (editar, mover, excluir). Sem `_id`, a
 * edição virava uma criação e duplicava a tarefa. Aqui as duas formas ficam sempre preenchidas.
 */
export function withBothIds<T extends Partial<Task>>(task: T): T {
  if (!task || typeof task !== 'object') return task;
  const id = task._id ?? task.id;
  return id ? { ...task, _id: String(id), id: String(id) } : task;
}

/** Mantém a primeira ocorrência de cada id; tarefas sem id passam como estão. */
export function dedupeById<T extends Partial<Task>>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((task) => {
    const key = taskKey(task);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
