<!--
  Contrato aberto (ou novo) em tela cheia, no celular. A barra de abas no topo (Geral, Checklist, PERT, Contexto,
  WOOP e abas de hábito) espelha a versão web tanto na criação quanto na edição.
-->
<template>
  <PhoneSheet ref="sheet" :title="create ? 'Novo contrato' : 'Contrato'" @close="onBack">
    <template #side>
      <button
        type="button"
        class="ph-seal contract-seal"
        :class="{ 'is-red': high }"
        :aria-label="`Prioridade ${priority}. Toque para mudar`"
        @click="cyclePriority"
      >
        P{{ priority }}
      </button>
    </template>

    <template #top>
      <nav class="contract-tabbar" role="tablist" aria-label="Seções do contrato">
        <button
          v-for="item in tabs"
          :key="item.id"
          type="button"
          role="tab"
          class="contract-tab-btn"
          :class="{ 'is-active': activeTabId === item.id }"
          :aria-selected="activeTabId === item.id"
          @click="selectTab(item.id)"
        >
          <span class="tab-btn-label">{{ item.label }}</span>
          <span v-if="item.badge" class="tab-btn-badge">{{ item.badge }}</span>
        </button>
      </nav>
    </template>

    <div class="contract-folio">
      <PhoneHallFiligree kind="page-corner" class="folio-corner is-tl" />
      <PhoneHallFiligree kind="page-corner" class="folio-corner is-tr" />
      <PhoneHallFiligree kind="page-corner" class="folio-corner is-bl" />
      <PhoneHallFiligree kind="page-corner" class="folio-corner is-br" />

      <div v-show="activeTabId === 'geral'">
        <div v-if="!create" class="contract-status">
          <div class="status-row" role="group" aria-label="Situação da missão">
            <button
              v-for="option in STATUSES"
              :key="option.value"
              type="button"
              class="ph-chip status-chip"
              :aria-pressed="status === option.value"
              :disabled="moving || status === 'done'"
              @click="onMove(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
          <TaskWaitingBox :task="task" />
          <StudyTaskButton :task="task" class="ph-btn is-wood" />
          <button
            v-if="status === 'doing' && !isWaiting(task)"
            type="button"
            class="ph-btn is-wood"
            @click="playTask(task)"
          >
            <PhoneIcon name="play" :size="15" tone="light" />
            <span>Começar foco nesta missão</span>
          </button>
        </div>

        <PhoneTaskForm
          :task="task"
          :projects="projects"
          :create="create"
          @valid="valid = $event"
          @close="emit('close')"
        />
      </div>

      <component
        :is="activeTab.component"
        v-if="activeTab?.component"
        class="contract-tab"
        :task="task"
        :tasks="tasks"
        :projects="projects"
        :create-or-edit="create ? 'Create' : 'Edit'"
        @navigate-task="emit('navigate-task', $event)"
        @navigate-context="emit('navigate-context', $event)"
        @close="emit('close')"
      />
    </div>

    <template #footer>
      <div class="contract-actions">
        <button
          type="button"
          class="ph-btn is-wood contract-cancel"
          @click="create ? emit('close') : emit('delete')"
        >
          {{ create ? 'Cancelar' : 'Excluir' }}
        </button>
        <PhoneHeroButton class="contract-hero-cta" :disabled="!valid" @click="emit('save')">
          {{ create ? 'Criar contrato' : 'Salvar' }}
        </PhoneHeroButton>
      </div>
    </template>
  </PhoneSheet>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, type Component } from 'vue';
import PhoneHeroButton from '~/components/phone/PhoneHeroButton.vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneSheet from '~/components/phone/PhoneSheet.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import StudyTaskButton from '~/features/academy/components/StudyTaskButton.vue';
import StartHelpTab from '~/features/mirror/components/StartHelpTab.vue';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import PhoneTaskForm from '~/features/tasks/components/phone/PhoneTaskForm.vue';
import TaskWaitingBox from '~/features/tasks/components/panels/TaskWaitingBox.vue';
import ChecklistTab from '~/features/tasks/components/tabs/ChecklistTab.vue';
import ContextTab from '~/features/tasks/components/tabs/ContextTab.vue';
import HabitStatsTab from '~/features/tasks/components/tabs/HabitStatsTab.vue';
import HabitTimelineTab from '~/features/tasks/components/tabs/HabitTimelineTab.vue';
import HistoryFocusTab from '~/features/tasks/components/tabs/HistoryFocusTab.vue';
import PertTab from '~/features/tasks/components/tabs/PertTab.vue';
import { useTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import {
  getEffectiveStatus,
  isHabitTask,
  type KanbanColumnStatus,
} from '~/features/tasks/composables/kanbanRules';
import { useNotes } from '~/composables/useNotes';
import { playTask } from '~/composables/usePlayTask';
import { notesLinkedTo } from '~/composables/utils/notes';
import { priorityBucket } from '~/composables/utils/taskFilters';
import { isWaiting } from '~/composables/utils/waiting';
import type { LineageNavigation, TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

const props = defineProps<{
  task: TaskLike;
  tasks: TaskLike[];
  projects: Project[];
  create: boolean;
  /** troca a situação com as regras do quadro; devolve se trocou */
  move: (status: KanbanColumnStatus) => Promise<boolean>;
}>();
const emit = defineEmits<{
  close: [];
  save: [];
  delete: [];
  'navigate-task': [id: string];
  'navigate-context': [context: LineageNavigation];
}>();

interface ContractTab {
  id: string;
  label: string;
  badge?: string;
  component?: Component;
}

const STATUSES: ReadonlyArray<{ value: KanbanColumnStatus; label: string }> = [
  { value: 'todo', label: 'A cumprir' },
  { value: 'doing', label: 'Em combate' },
  { value: 'done', label: 'Cumprida' },
];

const { edit } = useTaskDraft(() => props.task);
const { helpOf, takeRequest } = useStartHelps();
const checklistCount = computed(() =>
  Array.isArray(props.task.checklist) ? props.task.checklist.length : 0,
);

const { notes, ensure: ensureNotes } = useNotes();
void ensureNotes();
const noteCount = computed(() => {
  const id = String(props.task._id ?? props.task.id ?? '');
  return id ? notesLinkedTo(notes.value, { kind: 'task', id }).length : 0;
});

const tabs = computed<ContractTab[]>(() => [
  { id: 'geral', label: 'Geral' },
  ...(helpOf(props.task) ? [{ id: 'start', label: 'Começar', component: StartHelpTab }] : []),
  {
    id: 'checklist',
    label: 'Checklist',
    badge: checklistCount.value ? String(checklistCount.value) : undefined,
    component: ChecklistTab,
  },
  { id: 'pert', label: 'PERT', component: PertTab },
  {
    id: 'context',
    label: 'Contexto',
    badge: noteCount.value ? `📝${noteCount.value}` : undefined,
    component: ContextTab,
  },
  ...(!props.create && isHabitTask(props.task)
    ? [
        { id: 'timeline', label: 'Linha', component: HabitTimelineTab },
        { id: 'stats', label: 'Stats', component: HabitStatsTab },
      ]
    : []),
  { id: 'history', label: 'WOOP', component: HistoryFocusTab },
]);

const sheet = ref<InstanceType<typeof PhoneSheet> | null>(null);
const activeTabId = ref<string>(takeRequest(props.task) && helpOf(props.task) ? 'start' : 'geral');
const activeTab = computed(() => tabs.value.find((item) => item.id === activeTabId.value) ?? null);
const valid = ref(true);
const priority = computed(() => Math.min(4, Math.max(1, Math.round(Number(props.task.priority) || 1))));
const high = computed(() => priorityBucket(priority.value) === 'high');

function cyclePriority() {
  edit({ priority: priority.value >= 4 ? 1 : priority.value + 1 });
}

function selectTab(id: string) {
  activeTabId.value = id;
  void nextTick(() => sheet.value?.scrollToTop());
}
/** voltar sai primeiro da aba secundária para Geral */
function onBack() {
  if (activeTabId.value !== 'geral') activeTabId.value = 'geral';
  else emit('close');
}

const status = ref(getEffectiveStatus(props.task));
const moving = ref(false);
async function onMove(next: KanbanColumnStatus) {
  if (next === status.value) return;
  moving.value = true;
  if (await props.move(next)) status.value = next;
  moving.value = false;
}
</script>

<style scoped src="./PhoneContractSheet.css"></style>
