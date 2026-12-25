// Arrastar e soltar do quadro de missões: o cartão que está sendo arrastado, a coluna sob o cursor, a imagem do
// arrasto, as regras de soltar e a chamada à loja que muda o status. Quem desenha é `KanbanBoard.vue`.
import { askConfirm } from '~/composables/ui/useConfirm';
import { ref, type Ref } from 'vue';
import type { Task, MaybeTask } from '~/models/Task';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { useTaskStore } from '~/stores/task';
import {
  getEffectiveStatus,
  getMoveBlockReason,
  getWipWarning,
  getTaskId,
  type KanbanColumnStatus,
} from '~/features/tasks/composables/kanbanRules';

export interface KanbanMove {
  task: Task;
  taskId: string;
  fromStatus: KanbanColumnStatus;
  toStatus: KanbanColumnStatus;
}

export interface KanbanDragOptions {
  /** o quadro trava (nada arrasta nem solta) enquanto uma folha está em zoom */
  isLocked: Readonly<Ref<boolean>>;
  getTasks: () => Task[];
  showSnack: (message: string) => void;
  /** Limite de tarefas em andamento (0 desliga). */
  getWipLimit?: () => number;
  /** a loja aceitou a troca de coluna */
  onMoved: (move: KanbanMove) => void;
}

export function useKanbanDrag({
  isLocked,
  getTasks,
  showSnack,
  onMoved,
  getWipLimit,
}: KanbanDragOptions) {
  const { playParchmentDragSound } = useGuildAudio();

  const draggingTaskId = ref<string | null>(null);
  const draggingFromStatus = ref<KanbanColumnStatus | null>(null);
  const movingTaskId = ref<string | null>(null);
  /** coluna sob o cursor durante o arrasto (realce do painel) */
  const dragOverStatus = ref<KanbanColumnStatus | null>(null);

  /** clone do papel usado como imagem do arrasto; sai no dragend */
  let dragPreviewEl: HTMLElement | null = null;

  function onDragStart(e: DragEvent, task: MaybeTask, fromStatus: KanbanColumnStatus) {
    if (isLocked.value) {
      e.preventDefault();
      return;
    }

    if (task?.isConcluded) {
      e.preventDefault();
      showSnack('Tarefa já concluída não pode ser movida.');
      return;
    }

    const taskId = getTaskId(task);
    if (!taskId) {
      e.preventDefault();
      showSnack('Não foi possível mover a tarefa: identificador ausente.');
      return;
    }

    draggingTaskId.value = taskId;
    draggingFromStatus.value = fromStatus;
    playParchmentDragSound();

    const handleEl = e.target instanceof HTMLElement ? e.target : null;
    const wrapper = handleEl?.closest?.('.kanban-card-wrapper') as HTMLElement | null;
    const scaleEl = (wrapper?.querySelector?.('.kanban-card-scale') as HTMLElement | null) ?? null;

    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.dropEffect = 'move';
      } catch {
        // ignore
      }
      e.dataTransfer.setData('text/plain', taskId);

      // HTML5 DnD drag images are a one-time snapshot on dragstart.
      // Create an offscreen clone with tilt + shadow so the "hand" feels like grabbing the sheet,
      // without rotating the source card that stays in the column.
      if (scaleEl instanceof HTMLElement) {
        const preview = scaleEl.cloneNode(true) as HTMLElement;
        preview.classList.add('kanban-drag-preview');
        preview.style.position = 'absolute';
        preview.style.top = '-10000px';
        preview.style.left = '-10000px';
        preview.style.pointerEvents = 'none';

        document.body.appendChild(preview);
        // o navegador pode capturar a imagem do arrasto depois do dragstart (Edge): o clone só sai no dragend
        dragPreviewEl?.remove();
        dragPreviewEl = preview;

        const r = scaleEl.getBoundingClientRect();
        const offsetX = Math.max(0, Math.min(r.width / 2, 140));
        const offsetY = Math.max(0, Math.min(r.height / 3, 110));
        try {
          e.dataTransfer.setDragImage(preview, offsetX, offsetY);
        } catch {
          // ignore if browser refuses custom drag image
        }
      }
    }
  }

  function onDragEnd() {
    dragPreviewEl?.remove();
    dragPreviewEl = null;
    draggingTaskId.value = null;
    draggingFromStatus.value = null;
    dragOverStatus.value = null;
  }

  function onDragLeaveColumn(e: DragEvent, status: KanbanColumnStatus) {
    const section = e.currentTarget as HTMLElement | null;
    const to = e.relatedTarget as Node | null;
    if (section && to && section.contains(to)) return;
    if (dragOverStatus.value === status) dragOverStatus.value = null;
  }

  function onDragOverColumn(e: DragEvent, status: KanbanColumnStatus) {
    if (isLocked.value) return;
    if (draggingTaskId.value) dragOverStatus.value = status;
    if (e.dataTransfer) {
      try {
        e.dataTransfer.dropEffect = 'move';
      } catch {
        // ignore
      }
    }
  }

  async function onDropOnColumn(e: DragEvent, toStatus: KanbanColumnStatus) {
    if (isLocked.value) return;

    const taskId = e.dataTransfer?.getData('text/plain') || draggingTaskId.value;
    if (!taskId) return;

    const task = getTasks().find((t) => getTaskId(t) === taskId);
    if (task) await moveTask(task, toStatus, draggingFromStatus.value ?? getEffectiveStatus(task));
    onDragEnd();
  }

  /** Troca a coluna de uma missão com as mesmas regras do arrasto (no celular ela muda por um toque). */
  async function moveTask(
    task: Task,
    toStatus: KanbanColumnStatus,
    fromStatus: KanbanColumnStatus = getEffectiveStatus(task),
  ): Promise<boolean> {
    const taskId = getTaskId(task);
    if (!taskId) return false;

    const blockReason = getMoveBlockReason(task, toStatus);
    if (blockReason) {
      showSnack(blockReason);
      return false;
    }

    // Limite de andamento: aviso suave, a pessoa decide
    const wipWarning = getWipWarning(getTasks(), task, toStatus, getWipLimit?.() ?? 0);
    if (wipWarning) {
      const keepGoing = await askConfirm({
        title: 'Limite de andamento',
        message: wipWarning,
        confirmText: 'Mover mesmo assim',
        cancelText: 'Deixar onde está',
      });
      if (!keepGoing) return false;
    }

    // Use store to move task status (calls backend API)
    const taskStore = useTaskStore();
    movingTaskId.value = taskId;
    const { success, error } = await taskStore.setTaskStatus(taskId, toStatus);
    movingTaskId.value = null;

    if (success) {
      onMoved({ task, taskId, fromStatus, toStatus });
    } else {
      showSnack(String(error || 'Não foi possível mover a tarefa.'));
      console.error('Erro ao mover tarefa:', error);
    }
    return success;
  }

  return {
    draggingTaskId,
    movingTaskId,
    dragOverStatus,
    onDragStart,
    onDragEnd,
    onDragLeaveColumn,
    onDragOverColumn,
    onDropOnColumn,
    moveTask,
  };
}
