import { confirmTaskDeletion } from '~/composables/useTaskImpact';
import { useTaskStore } from '~/stores/task';
import { notify } from '~/composables/ui/useNotice';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';
import type { Task } from '~/models/Task';
import type { Ref } from 'vue';

/** `seriesScope` vem do formulário do hábito: para onde vai a edição (não é um campo da tarefa). */
type EditedTask = Task & { id?: string; seriesScope?: 'one' | 'series' };

const HABIT_DELETE_NOTE =
  'É a ocorrência aberta de um hábito: sem ela, ele para de se repetir. Para deixar passar só esta vez, use “Pular”; para parar e poder retomar depois, “Encerrar hábito”.';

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
    const { _id: rawId, id: legacyId, seriesScope, ...data } = task as EditedTask;
    const _id = rawId ?? legacyId;
    const isCreate = create.value || !_id;

    if (isCreate) {
      const type = (task as any)?.microTaskType;
      if (type === 'habit') {
        // a folha fica aberta quando falha: fechar jogaria fora o que foi preenchido
        if ((await taskStore.createHabit(data as any)) === null) {
          notify('Não foi possível criar o hábito. Confira a repetição e tente de novo.', 'error');
          return;
        }
      } else if (type) {
        await taskStore.createMicroTask(data as any);
      } else {
        await taskStore.createTask(data);
      }
      emit('remove-last-task');
      createRef.value = false;
    } else if (seriesScope === 'series') {
      const result = await taskStore.updateHabitSeries(_id, data as Partial<Task>);
      if (!result.success) {
        notify('Não foi possível editar a série. Confira a repetição e tente de novo.', 'error');
        return;
      }
    } else {
      const changes = { ...data, _id } as Task;
      if (task.parentRecurringId) {
        // só esta vez: a repetição e o lembrete são da série
        delete changes.recurringRule;
        delete changes.habitReminder;
      }
      await taskStore.updateTask(_id as any, changes);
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

    const task = taskStore.tasks?.find((t) => (t._id || t.id) === id);
    const stopsHabit = task && isHabitTask(task) && !task.isConcluded;
    const confirmed = stopsHabit
      ? await confirmTaskDeletion(id, task.name, HABIT_DELETE_NOTE)
      : await confirmTaskDeletion(id, task?.name);
    if (!confirmed) return;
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
