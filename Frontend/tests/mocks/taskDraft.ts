import { reactive, readonly } from 'vue';
import { TASK_DRAFT, type EditTaskDraft } from '~/features/tasks/composables/useTaskDraft';

/** Faz o papel do quadro, dono do rascunho. A ficha recebe a tarefa só para leitura: escrever direto não tem efeito. */
export function draftOwner(task: any) {
  const draft = reactive(task);
  const edit: EditTaskDraft = (_task, patch) => Object.assign(draft, patch);
  return { task: readonly(draft) as any, provide: { [TASK_DRAFT as symbol]: edit } };
}
