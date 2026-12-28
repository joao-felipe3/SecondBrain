<template>
  <div class="kanban-root" :class="[`layout-${layout}`, { locked: isLocked }]">
    <!-- celular: placas suspensas, deslize horizontal e botões rápidos; o contrato abre em tela cheia -->
    <template v-if="layout === 'phone'">
      <PhoneKanbanTabs
        :active-column="activeColumn"
        :todo-count="tasksByStatus.todo.length"
        :doing-label="wipCounterLabel(doingCount, wipLimit)"
        :doing-count="doingCount"
        :done-count="tasksByStatus.done.length"
        :highlight-column="swipeTargetColumn"
        @select="selectColumn"
      />
      <div class="mural-panel">
        <PhoneHallFiligree
          v-for="corner in ['is-tl', 'is-tr', 'is-bl', 'is-br']"
          :key="corner"
          kind="page-corner"
          class="panel-corner"
          :class="corner"
        />
        <p v-if="!tasksByStatus[activeColumn].length" class="ph-empty">
          {{ columns.find((c) => c.status === activeColumn)?.empty }}
        </p>
        <PhoneTaskRow
          v-for="(task, idx) in visibleTasksByStatus[activeColumn]"
          :key="getTaskId(task) ?? undefined"
          :task="task"
          :projects="projects"
          :featured="idx === 0 && activeColumn !== 'done'"
          @open="openSheet(task)"
          @move="(to) => moveTask(task, to)"
          @swipe-target="swipeTargetColumn = $event"
          @habit-complete="handleHabitComplete"
          @habit-skip="handleHabitSkip"
        />
        <button
          v-if="tasksByStatus[activeColumn].length > visibleTasksByStatus[activeColumn].length"
          type="button"
          class="ph-btn is-wood phone-more"
          @click="bumpVisible(activeColumn)"
        >
          Ver mais {{ tasksByStatus[activeColumn].length - visibleTasksByStatus[activeColumn].length }}
        </button>
      </div>
      <CognitiveNextStepBar
        v-show="!isLocked"
        :scene-dock="false"
        :start-collapsed="true"
        :next-step="nextStep"
        :zeigarnik-items="zeigarnikItems"
        :project-chunks="projectChunks"
        :active-chunk-key="activeChunkKey"
        :dismissed="dismissedLocal.has('next-step-bar')"
        @open-task="openSheet($event)"
        @select-chunk="activeChunkKey = $event"
        @dismiss="dismissSuggestion($event)"
      />
      <PhoneSwipeTip />
      <PhoneContractSheet
        v-if="zoomedTask"
        :key="getTaskId(zoomedTask) ?? 'novo'"
        :task="zoomedTask"
        :tasks="props.tasks"
        :projects="projects"
        :create="create"
        :move="moveOpenTask"
        @close="zoomOutTask"
        @save="handleEdit(zoomedTask)"
        @delete="handleDelete(getTaskId(zoomedTask) ?? '')"
        @navigate-task="handleNavigateTask"
        @navigate-context="handleNavigateContext"
      />
    </template>

    <CognitiveNextStepBar
      v-if="layout !== 'phone'"
      v-show="!isLocked"
      :scene-dock="layout === 'scene'"
      :start-collapsed="false"
      :next-step="nextStep"
      :zeigarnik-items="zeigarnikItems"
      :project-chunks="projectChunks"
      :active-chunk-key="activeChunkKey"
      :dismissed="dismissedLocal.has('next-step-bar')"
      @open-task="openSheet($event)"
      @select-chunk="activeChunkKey = $event"
      @dismiss="dismissSuggestion($event)"
    />

    <div v-if="layout === 'scene'" class="kanban-columns" :class="{ 'kanban-columns-hidden': isLocked }">
      <section
        v-for="col in columns"
        :key="col.status"
        class="kanban-column"
        :class="{ 'is-drop-target': dragOverStatus === col.status }"
        :data-status="col.status"
        @dragenter.prevent="onDragOverColumn($event, col.status)"
        @dragover.prevent="onDragOverColumn($event, col.status)"
        @dragleave="onDragLeaveColumn($event, col.status)"
        @drop.prevent="onDropOnColumn($event, col.status)"
      >
        <!-- no layout em cena o cabeçalho é escrito sobre a placa rúnica pintada -->
        <header class="kanban-column-header">
          <span class="kanban-title">{{ col.label }}</span>
          <span
            class="kanban-count"
            :class="{
              'is-over': col.status === 'doing' && wipLimit > 0 && doingCount > wipLimit,
            }"
            :title="
              col.status === 'doing' && wipLimit > 0 ? `Limite de andamento: ${wipLimit}` : undefined
            "
            >{{
              col.status === 'doing'
                ? wipCounterLabel(doingCount, wipLimit)
                : tasksByStatus[col.status].length
            }}</span
          >
        </header>

        <div
          class="kanban-column-body"
          :ref="(el) => setColumnBodyRef(col.status, el)"
          :style="columnBodyStyle(col.status)"
          @dragenter.prevent="onDragOverColumn($event, col.status)"
          @dragover.prevent="onDragOverColumn($event, col.status)"
          @drop.stop.prevent="onDropOnColumn($event, col.status)"
        >
          <p v-if="!tasksByStatus[col.status].length" class="kanban-empty">{{ col.empty }}</p>

          <div
            v-for="(task, idx) in visibleTasksByStatus[col.status]"
            :key="getTaskId(task) ?? undefined"
            class="kanban-card-wrapper"
            :class="{
              dragging: draggingTaskId === getTaskId(task),
              moving: movingTaskId === getTaskId(task),
            }"
            :data-task-id="getTaskId(task)"
            :style="getCardJitterStyle(idx)"
            @click="openTask($event, task)"
          >
            <button
              class="kanban-drag-handle"
              type="button"
              aria-label="Arrastar tarefa"
              title="Arrastar"
              :draggable="!isLocked && !task.isConcluded"
              @click.stop
              @pointerdown.stop
              @mousedown.stop
              @dragstart="onDragStart($event, task, col.status)"
              @dragend="onDragEnd"
            >
              ⋮⋮
            </button>

            <!-- Reusa o visual/preview atual de task (papel antigo + preview) -->
            <div class="kanban-card-scale">
              <TaskPaper
                :task="task"
                :tasks="props.tasks"
                :positionStyle="{}"
                :projects="projects"
                :zoomed="false"
                :create="false"
                :colors="getProjectColors(task.project || '', projects)"
                @habit-complete="handleHabitComplete"
                @habit-skip="handleHabitSkip"
              />
              <KanbanCardAccents :task="task" :column="col.status" />
            </div>
          </div>

          <button
            v-if="tasksByStatus[col.status].length > visibleTasksByStatus[col.status].length"
            type="button"
            class="kanban-show-more"
            @click.stop="bumpVisible(col.status)"
          >
            Ver mais {{ tasksByStatus[col.status].length - visibleTasksByStatus[col.status].length }}
          </button>

          <!-- Sentinel: when it becomes visible, we render more tasks for this column -->
          <div class="kanban-sentinel" :ref="(el) => setSentinelRef(col.status, el)" />
        </div>
      </section>
    </div>

    <!-- Zoom overlay reutiliza o mesmo Paper/ZoomedContent existente.
         Vai para o <body>: o mural é posicionado sobre a cena e um ancestral com transform
         prenderia o `position: fixed` dentro dele. -->
    <Teleport v-if="layout === 'scene'" to="body">
      <!-- véu escuro atrás da folha: entra junto com o zoom (zoomed) e sai junto com a volta (zoomed = false) -->
      <transition name="zoom-backdrop-fade">
        <div v-if="zoomed || zoomedTask" class="zoom-backdrop" aria-hidden="true" />
      </transition>
      <transition name="zoom-fade">
        <div v-if="zoomedTask" class="zoom-container">
          <TaskPaper
            class="zoomed-task-paper"
            :key="zoomed ? 'edit' : 'view'"
            :task="zoomedTask"
            :tasks="props.tasks"
            :positionStyle="{}"
            :projects="projects"
            :zoomed="zoomed"
            :create="create"
            :colors="getProjectColors(zoomedTask?.project || '', projects)"
            @close="zoomOutTask"
            @close-zoom="zoomOutTask"
            @edit-task="handleEdit"
            @delete-task="handleDelete"
            @navigate-task="handleNavigateTask"
            @navigate-context="(p) => handleNavigateContext(p)"
            @habit-complete="handleHabitComplete"
            @habit-skip="handleHabitSkip"
          />
        </div>
      </transition>
    </Teleport>

    <!-- Completion Feedback Modal -->
    <CompletionFeedbackModal
      :is-open="completionModalOpen"
      :task="completionModalTask"
      @close="completionModalOpen = false"
      @confirmed="handleFeedbackConfirmed"
    />

    <ClientOnly>
      <v-snackbar v-model="snackbarOpen" :timeout="2600" location="top" color="surface">
        {{ snackbarText }}
      </v-snackbar>
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import type { LineageNavigation, Task } from '~/models/Task';
import TaskPaper from '~/features/tasks/components/board/Paper.vue';
import CompletionFeedbackModal from '~/features/tasks/components/modals/CompletionFeedbackModal.vue';
import { lastUndone } from '~/stores/task.held';
import PhoneContractSheet from '~/features/tasks/components/phone/PhoneContractSheet.vue';
import PhoneKanbanTabs from '~/features/tasks/components/phone/PhoneKanbanTabs.vue';
import PhoneTaskRow from '~/features/tasks/components/phone/PhoneTaskRow.vue';
import PhoneSwipeTip from '~/features/tasks/components/phone/PhoneSwipeTip.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import KanbanCardAccents from '~/features/tasks/components/kanban/KanbanCardAccents.vue';
import CognitiveNextStepBar from '~/features/tasks/components/kanban/CognitiveNextStepBar.vue';
import { useCognitiveSummary } from '~/features/tasks/composables/useCognitiveSummary';
import { getProjectColors } from '~/composables/utils/useColor';
import { provideTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import { useZoomState } from '~/features/tasks/composables/useZoomState';
import { useZoomController } from '~/features/tasks/composables/useZoomController';
import { useTaskActions } from '~/features/tasks/composables/useTaskActions';
import { matchesTaskFilters, sortTasks } from '~/composables/utils/taskFilters';
import { useTaskFilterState } from '~/composables/utils/useTaskFilterState';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { vibrate } from '~/composables/ui/useHaptics';
import { useTaskStore } from '~/stores/task';
import { useUiGuildStore } from '~/stores/uiGuild';
import {
  getCardJitterStyle,
  getEffectiveStatus,
  getTaskId,
  isDoneVisible,
  wipCounterLabel,
  type KanbanColumnStatus,
} from '~/features/tasks/composables/kanbanRules';
import { useKanbanDrag } from '~/features/tasks/composables/useKanbanDrag';
import { useKanbanColumns } from '~/features/tasks/composables/useKanbanColumns';
import { useSettings } from '~/composables/useSettings';
import { isWaiting } from '~/composables/utils/waiting';
import type { Project } from '~/models/Project';

interface Props {
  tasks: Task[];
  projects: Project[];
  projectFilter?: string;
  typeFilter?: string;
  priorityFilter?: string;
  initialZoomedTask?: Task | null;
  /**
   * `scene`: as 3 colunas ficam sobre os painéis pintados do mural (posições em variáveis CSS do
   * palco, ver useTasksScene). `phone`: abas com uma missão por linha.
   */
  layout?: 'scene' | 'phone';
}

const props = withDefaults(defineProps<Props>(), {
  projectFilter: '',
  typeFilter: '',
  priorityFilter: '',
  initialZoomedTask: null,
  layout: 'scene',
});

const emit = defineEmits([
  'zoom-in',
  'zoom-out',
  'remove-last-task',
  'task-moved',
  'refresh',
  'feedback-action',
  'habit-completed',
  'habit-skipped',
]);

// Filter state removed - now using props from parent

const columns: Array<{ status: KanbanColumnStatus; label: string; empty: string }> = [
  { status: 'todo', label: 'Contratos Abertos', empty: 'Nenhum contrato no mural.' },
  { status: 'doing', label: 'Em Andamento', empty: 'Nenhuma missão em andamento.' },
  { status: 'done', label: 'Missões Cumpridas', empty: 'Nenhuma vitória nas últimas 24 h.' },
];

// Celular: a aba ativa vive na store para sobreviver ao remount do board (`:key` no Main).
const uiGuild = useUiGuildStore();
const activeColumn = computed<KanbanColumnStatus>(() => uiGuild.mobileTaskTab);
const swipeTargetColumn = ref<KanbanColumnStatus | null>(null);
function selectColumn(tab: KanbanColumnStatus) {
  uiGuild.setMobileTaskTab(tab);
}

const { playWaxStampSound, playQuillScratchSound, playPaperTearSound } = useGuildAudio();

const zoomState = useZoomState();
const { zoomedTask, zoomed, create } = zoomState;
provideTaskDraft(zoomState.editDraft);

const { zoomIntoTask, zoomOutTask } = useZoomController({
  emit,
  state: zoomState,
});

// Abrir uma folha que já está no quadro nunca é criação. Sem isto, depois de criar um contrato o
// `create` ficava ligado: a próxima folha aberta mostrava "Create" e salvar duplicava a tarefa.
function openTask(event: MouseEvent, task: Task) {
  zoomState.create.value = false;
  return zoomIntoTask(event, task);
}

/** Abre a folha direto, sem a animação do cartão até ela (o celular e o guia cognitivo). */
function openSheet(task: Task) {
  zoomState.zoomedTask.value = task;
  zoomState.zoomed.value = true;
  zoomState.create.value = false;
  zoomState.createRef.value = false;
  emit('zoom-in');
}

async function moveOpenTask(toStatus: KanbanColumnStatus) {
  const task = zoomedTask.value;
  if (!task || !(await moveTask(task, toStatus))) return false;
  // cumprida: a folha fecha e o feedback de conclusão assume; nas outras a pessoa segue editando
  if (toStatus === 'done') await zoomOutTask();
  else zoomState.editDraft(task, { status: toStatus });
  return true;
}

// Watch para abrir automaticamente tarefa recém-criada
watch(
  () => props.initialZoomedTask,
  (newTask) => {
    if (newTask) {
      nextTick(() => {
        zoomState.zoomedTask.value = newTask;
        zoomState.zoomed.value = true;
        // If the task has no id yet, it's a NEW task being created.
        // This flag is used by `useTaskActions.handleEdit` to decide between POST(create) and PATCH(update).
        zoomState.create.value = !getTaskId(newTask as Task);
        zoomState.createRef.value = true;
        emit('zoom-in');
      });
    }
  },
  { deep: true, immediate: true },
);

const taskActions = useTaskActions({
  emit,
  zoomOutTask,
  createRef: zoomState.createRef,
  create: zoomState.create,
});

// SFX do mural: pena ao salvar, folha rasgando ao excluir; só quando o servidor aceitou
async function handleEdit(task: Task) {
  if (await taskActions.handleEdit(task)) playQuillScratchSound();
}

async function handleDelete(taskId: string) {
  return taskActions.handleDelete(taskId, playPaperTearSound);
}

function handleNavigateTask(taskId: string) {
  const nextTask = (props.tasks || []).find((task) => getTaskId(task) === taskId);
  if (!nextTask) return;

  zoomState.zoomedTask.value = nextTask;
  zoomState.zoomed.value = true;
  zoomState.create.value = false;
  zoomState.createRef.value = false;
  emit('zoom-in');
}

function handleNavigateContext(payload: LineageNavigation) {
  // Reuse Board's approach: if objective/project -> open /projects, if wbs -> set query
  const level = String(payload?.level || '');
  const project = props.projects.find((p) => p.name === payload.projectId);
  const projectId = String(project?._id || '');
  const wbsNodeId = String(payload?.wbsNodeId || '');

  if ((level === 'objective' || level === 'project') && projectId) {
    // open projects page with appropriate slide focus
    const focusParam = level === 'objective' ? 'objective' : 'project';
    window.location.href = `/projects?projectId=${encodeURIComponent(projectId)}&focus=${focusParam}&from=task-lineage`;
    return;
  }

  if (level === 'wbs' && wbsNodeId) {
    // Redirect to projects page with focus on WBS and include wbsNodeId
    // If we have projectId, include it; otherwise still redirect so projects page can handle wbs-only focus
    const params = new URLSearchParams();
    if (projectId) params.set('projectId', projectId);
    params.set('wbsNodeId', wbsNodeId);
    params.set('focus', 'wbs');
    params.set('from', 'task-lineage');
    const url = `/projects?${params.toString()}`;
    window.location.href = url;
  }
}

const isLocked = computed(() => !!zoomed.value);

/**
 * Handlers para hábitos completados dentro do Kanban
 * (sem abrir zoom - ação rápida)
 */
async function handleHabitComplete(habitId: string) {
  const taskStore = useTaskStore();
  const habit = (props.tasks || []).find((t) => getTaskId(t) === habitId);
  if (!habit) return;

  // quem conclui é o próprio cartão (`HabitPreview`); aqui só o aviso
  playWaxStampSound();
  vibrate('stamp');
  showSnack('🎉 Hábito completado!');
  emit('habit-completed', { habitId, completedAt: new Date() });
}

/**
 * Handlers para hábitos pulados dentro do Kanban
 * (sem abrir zoom - ação rápida)
 */
async function handleHabitSkip(habitId: string) {
  const taskStore = useTaskStore();
  const habit = (props.tasks || []).find((t) => getTaskId(t) === habitId);
  if (!habit) return;

  showSnack('⏭️ Hábito pulado! Streak não quebrada.');
  emit('habit-skipped', { habitId, skippedAt: new Date() });
}

const snackbarOpen = ref(false);
const snackbarText = ref('');
const completionModalOpen = ref(false);
const completionModalTask = ref<Task | null>(null);

function showSnack(message: string) {
  snackbarText.value = message;
  snackbarOpen.value = true;
}

// Filter tasks based on props filters (projeto, tipo, prioridade 1..4 -> baixa/média/alta)
const { extraFilters, sort: extraSort } = useTaskFilterState();
const { effective: appSettings, ensureSettings } = useSettings();
const wipLimit = computed(() => appSettings.value.wipLimit);
const activeChunkKey = ref<string | null>(null);

const { zeigarnikItems, nextStep, projectChunks, dismissedLocal, dismissSuggestion } =
  useCognitiveSummary(
    computed(() => props.tasks || []),
    computed(() => props.projects || []),
    computed(() => appSettings.value.chunkingThreshold ?? 7),
  );

const filteredTasks = computed(() => {
  const filtered = (props.tasks || []).filter((task) => {
    if (
      !matchesTaskFilters(task, {
        projectFilter: props.projectFilter,
        typeFilter: props.typeFilter,
        priorityFilter: props.priorityFilter,
        ...extraFilters.value,
      })
    ) {
      return false;
    }
    if (activeChunkKey.value) {
      const key = String(task.waveId || task.parentWbsNodeId || 'sem-etapa');
      return key === activeChunkKey.value;
    }
    return true;
  });
  // Sem ordem escolhida, vale a ordem de antes; escolhida, vale em todas as colunas
  return extraSort.value.key ? sortTasks(filtered, extraSort.value) : filtered;
});

const tasksByStatus = computed<Record<KanbanColumnStatus, Task[]>>(() => {
  const grouped: Record<KanbanColumnStatus, Task[]> = {
    todo: [],
    doing: [],
    done: [],
  };

  for (const task of filteredTasks.value) {
    const status = getEffectiveStatus(task);
    if (status === 'done' && !isDoneVisible(task)) {
      continue;
    }
    grouped[status].push(task);
  }

  return grouped;
});
/** Com o limite ligado, a que espera por alguém não ocupa lugar. */
const doingCount = computed(() => {
  const doing = tasksByStatus.value.doing;
  return wipLimit.value > 0 ? doing.filter((task) => !isWaiting(task)).length : doing.length;
});

// Colunas: lote visível com rolagem infinita e tamanho das folhas pela largura de cada painel
const { visibleTasksByStatus, setColumnBodyRef, setSentinelRef, columnBodyStyle, bumpVisible } =
  useKanbanColumns({
    tasksByStatus,
    taskCount: () => props.tasks?.length,
    initialLimit: () => appSettings.value.cognitiveVisibleLimit ?? 7,
  });

onMounted(() => {
  void ensureSettings();
});

// Arrastar e soltar: as regras ficam em kanbanRules e o estado e os eventos em useKanbanDrag
const {
  draggingTaskId,
  movingTaskId,
  dragOverStatus,
  onDragStart,
  onDragEnd,
  onDragLeaveColumn,
  onDragOverColumn,
  onDropOnColumn,
  moveTask,
} = useKanbanDrag({
  isLocked,
  getTasks: () => props.tasks || [],
  showSnack,
  getWipLimit: () => wipLimit.value,
  onMoved: ({ task, taskId, fromStatus, toStatus }) => {
    // If moving to 'done', trigger completion feedback modal
    if (toStatus === 'done') {
      playWaxStampSound();
      vibrate('stamp');
      completionModalTask.value = task;
      completionModalOpen.value = true;
    }

    emit('task-moved', {
      taskId,
      fromStatus,
      toStatus,
    });
  },
});

watch(lastUndone, (undone) => {
  if (undone && undone.id === getTaskId(completionModalTask.value)) completionModalOpen.value = false;
});

function handleFeedbackConfirmed(feedbackData?: { action?: string }) {
  // Close modal
  const taskId = getTaskId(completionModalTask.value);
  completionModalOpen.value = false;
  completionModalTask.value = null;

  // Show success message
  showSnack('✓ Feedback registrado! Tarefa concluída com sucesso.');

  // Emit event for parent component if needed
  if (taskId) {
    emit('task-moved', {
      taskId,
      toStatus: 'done',
      feedback: feedbackData,
    });

    const action = feedbackData?.action;
    if (action) {
      emit('feedback-action', {
        taskId,
        action,
        payload: feedbackData,
      });

      if (action === 'raise-impediment') {
        showSnack('Impedimento registrado no feedback.');
      } else if (action === 'notify-dependency') {
        showSnack('Dependência marcada no feedback.');
      }
    }
  }
}
</script>

<style scoped src="./KanbanBoard.css"></style>
