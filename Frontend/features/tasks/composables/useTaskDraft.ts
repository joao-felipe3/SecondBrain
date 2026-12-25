// O rascunho da folha tem um dono só: `useZoomState`, no quadro. As fichas leem a tarefa que recebem e pedem a ele cada
// mudança; nenhuma escreve no objeto recebido. É `provide`, e não evento, porque uma resposta do servidor pode chegar
// depois que a aba saiu da tela, e o Vue descarta os eventos de quem já saiu.
import { computed, inject, provide, type InjectionKey } from 'vue';
import type { MaybeTask, TaskLike } from '~/models/Task';

export type TaskPatch = Record<string, unknown>;
export type EditTaskDraft = (task: object, patch: TaskPatch) => void;

export const TASK_DRAFT: InjectionKey<EditTaskDraft> = Symbol('rascunho da tarefa');

/** No quadro, que é o dono do rascunho. */
export function provideTaskDraft(edit: EditTaskDraft) {
  provide(TASK_DRAFT, edit);
}

/** Na ficha: `edit` muda alguns campos de uma vez; `field` é um campo pronto para o `v-model`. */
export function useTaskDraft(current: () => MaybeTask) {
  const editDraft = inject(TASK_DRAFT, null);
  if (!editDraft) throw new Error('Ficha de tarefa sem o dono do rascunho (provideTaskDraft).');

  /** Vale na hora: logo depois, a tarefa recebida já traz o valor novo. */
  function edit(patch: TaskPatch) {
    const task = current();
    if (task) editDraft!(task, patch);
  }
  const field = <K extends keyof TaskLike>(name: K) =>
    computed<TaskLike[K]>({
      get: () => current()?.[name],
      set: (value) => edit({ [name]: value }),
    });

  return { edit, field };
}
