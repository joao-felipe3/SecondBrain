import { confirmTaskDeletion } from '~/composables/useTaskImpact';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';
import type { Ref } from 'vue';

export function useTaskActions(params: {
  emit: (event: string, payload?: any) => void;
  zoomOutTask: () => Promise<void> | void;
  createRef: Ref<boolean>;
  create: Ref<boolean>;
}) {
  const { emit, zoomOutTask, createRef, create } = params;
  const taskStore = useTaskStore();

  async function handleEdit(task: Task) {
    // a API pode devolver só `id`: sem olhar para ele, editar uma tarefa existente virava criar uma nova
    const { _id: rawId, id: legacyId, ...data } = task as Task & { id?: string };
    const _id = rawId ?? legacyId;
    const isCreate = create.value || !_id;

    if (isCreate) {
      const type = (task as any)?.microTaskType;
      if (type === 'habit') {
        await taskStore.createHabit(data as any);
      } else if (type) {
        await taskStore.createMicroTask(data as any);
      } else {
        await taskStore.createTask(data);
      }
      emit('remove-last-task');
      createRef.value = false;
    } else {
      await taskStore.updateTask(_id as any, task);
    }
    zoomOutTask();
  }

  /** `onConfirmed` roda depois do "Excluir" na pergunta (o som da folha rasgando). */
  async function handleDelete(taskId?: string, onConfirmed?: () => void) {
    const id = taskId?.trim();
    if (!id || id === 'undefined' || id === 'null') {
      console.error('Não foi possível remover a tarefa: identificador ausente.');
      return;
    }

    const name = taskStore.tasks?.find((t) => (t._id || t.id) === id)?.name;
    if (!(await confirmTaskDeletion(id, name))) return;
    onConfirmed?.();

    await zoomOutTask();
    const deleted = await taskStore.deleteTask(id);
    if (!deleted) return;

    emit('remove-last-task', id);

    createFallAnimation(id);
  }

  function handleCompleteFall(taskId: string) {
    emit('remove-last-task', taskId);
    createFallAnimation(taskId);
  }

  function createFallAnimation(taskId: string) {
    const paperEl = document.querySelector(`[data-task-id="${taskId}"]`) as HTMLElement | null;
    if (!paperEl) return;

    const rect = paperEl.getBoundingClientRect();
    const clone = paperEl.cloneNode(true) as HTMLElement;

    Object.assign(clone.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      transition: 'transform 1s ease, opacity 1s ease',
      zIndex: 9999,
      pointerEvents: 'none',
    });

    document.body.appendChild(clone);

    void clone.offsetWidth;

    clone.style.transform = 'translateY(200px) rotateZ(30deg)';
    clone.style.opacity = '0';

    setTimeout(() => {
      document.body.removeChild(clone);
    }, 1000);
  }

  return {
    handleEdit,
    handleDelete,
    handleCompleteFall,
  };
}
