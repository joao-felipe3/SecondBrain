// Estado da folha aberta no mural. Ela edita um rascunho, e não a tarefa da lista: o cartão só muda quando o servidor
// aceita. Fechar a folha descarta os rascunhos.
import { computed, reactive, ref, toRaw } from 'vue';
import { getTaskId } from '~/features/tasks/composables/kanbanRules';
import type { TaskPatch } from '~/features/tasks/composables/useTaskDraft';
import type { Task } from '~/models/Task';

/** Cópia funda de dados simples; `structuredClone` não aceita os objetos reativos do Vue. */
function copyOf<T>(value: T): T {
  const raw = toRaw(value);
  if (Array.isArray(raw)) return raw.map(copyOf) as T;
  if (raw && Object.getPrototypeOf(raw) === Object.prototype) {
    return Object.fromEntries(Object.entries(raw).map(([key, item]) => [key, copyOf(item)])) as T;
  }
  return raw;
}

export function useZoomState() {
  const draft = ref<Task | null>(null);
  /** um por tarefa: dá para ir a outra tarefa pela folha e voltar sem perder o que foi escrito */
  const drafts = new Map<string, Task>();

  const zoomedTask = computed<Task | null>({
    get: () => draft.value as Task | null,
    set: (task) => {
      if (!task) {
        drafts.clear();
        draft.value = null;
        return;
      }
      const key = getTaskId(task) ?? '';
      if (!drafts.has(key)) drafts.set(key, copyOf(task));
      draft.value = drafts.get(key)!;
    },
  });
  /** O único lugar que escreve num rascunho. Folha já fechada: não há mais o que mudar. */
  function editDraft(task: object, patch: TaskPatch) {
    const draft = toRaw(task) as Task;
    if ([...drafts.values()].includes(draft)) Object.assign(reactive(draft), patch);
  }
  const zoomed = ref(false);
  const create = ref(false);
  const createRef = ref(true);
  const originalRect = ref<DOMRect | null>(null);

  return {
    zoomedTask,
    editDraft,
    zoomed,
    create,
    createRef,
    originalRect,
  };
}
