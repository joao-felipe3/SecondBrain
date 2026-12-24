import { confirmTaskDeletion } from '~/composables/useTaskImpact';
import { offerRestore } from '~/composables/useTaskArchive';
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
  /** um pedido por vez: numa rede lenta, dois toques em "Criar" fariam duas tarefas */
  let busy = false;

  async function once(action: () => Promise<boolean>): Promise<boolean> {
    if (busy) return false;
    busy = true;
    try {
      return await action();
    } finally {
      busy = false;
    }
  }

  /** Devolve se gravou. Quando falha, avisa e deixa a folha aberta: fechar jogaria fora o que foi escrito. */
  const handleEdit = (task: Task) => once(() => save(task));

  async function save(task: Task): Promise<boolean> {
    // a API pode devolver só `id`: sem olhar para ele, editar uma tarefa existente virava criar uma nova
    const { _id: rawId, id: legacyId, seriesScope, ...data } = task as EditedTask;
    const _id = rawId ?? legacyId;
    const isCreate = create.value || !_id;

    if (isCreate) {
      const type = (task as any)?.microTaskType;
      if (type === 'habit') {
        // a hora do hábito está na regra dele
        delete data.remindAt;
        if (!(await taskStore.createHabit(data as any))) {
          notify('Não foi possível criar o hábito. Confira a repetição e tente de novo.', 'error');
          return false;
        }
      } else {
        const created = type
          ? await taskStore.createMicroTask(data as any)
          : await taskStore.createTask(data);
        if (!created) {
          notify('Não foi possível criar o contrato. O que você escreveu continua aqui.', 'error');
          return false;
        }
      }
      emit('remove-last-task');
      createRef.value = false;
    } else if (seriesScope === 'series') {
      const result = await taskStore.updateHabitSeries(_id, data as Partial<Task>);
      if (!result.success) {
        notify('Não foi possível editar a série. Confira a repetição e tente de novo.', 'error');
        return false;
      }
    } else {
      const changes = { ...data, _id } as Task;
      if (task.parentRecurringId) {
        // só esta vez: a repetição e o lembrete são da série
        delete changes.recurringRule;
        delete changes.habitReminder;
      }
      if (!(await taskStore.updateTask(_id as any, changes))) {
        notify('Não foi possível salvar o contrato. O que você escreveu continua aqui.', 'error');
        return false;
      }
    }
    void zoomOutTask();
    return true;
  }

  /** `onDeleted` roda quando a tarefa saiu de verdade (o som da folha rasgando). */
  const handleDelete = (taskId?: string, onDeleted?: () => void) =>
    once(() => remove(taskId, onDeleted));

  async function remove(taskId?: string, onDeleted?: () => void): Promise<boolean> {
    const id = taskId?.trim();
    if (!id || id === 'undefined' || id === 'null') {
      console.error('Não foi possível remover a tarefa: identificador ausente.');
      return false;
    }

    const task = taskStore.tasks?.find((t) => (t._id || t.id) === id);
    const stopsHabit = task && isHabitTask(task) && !task.isConcluded;
    const confirmed = stopsHabit
      ? await confirmTaskDeletion(id, task.name, HABIT_DELETE_NOTE)
      : await confirmTaskDeletion(id, task?.name);
    if (!confirmed) return false;

    if (!(await taskStore.deleteTask(id))) {
      notify('Não foi possível excluir a tarefa. Ela continua no mural.', 'error');
      return false;
    }
    onDeleted?.();
    offerRestore(`“${task?.name ?? 'Tarefa'}” foi para a lixeira.`, [id]);
    await zoomOutTask();
    emit('remove-last-task', id);
    createFallAnimation(id);
    return true;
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
