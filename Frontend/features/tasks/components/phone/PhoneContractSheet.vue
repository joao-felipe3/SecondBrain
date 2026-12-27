<!--
  Contrato aberto (ou novo) em tela cheia, no celular. O formulário vem primeiro; as outras folhas do contrato
  (checklist, tempo, contexto, histórico) são linhas em "Mais detalhes" que abrem por cima dele.
-->
<template>
  <PhoneSheet
    ref="sheet"
    :title="tab ? tab.label : create ? 'Novo contrato' : 'Contrato'"
    @close="onBack"
  >
    <template #side>
      <span class="ph-seal contract-seal" :class="{ 'is-red': high }"
        >P{{ Number(task.priority) || 1 }}</span
      >
    </template>

    <component
      :is="tab.component"
      v-if="tab"
      class="contract-tab"
      :task="task"
      :tasks="tasks"
      :projects="projects"
      create-or-edit="Edit"
      @navigate-task="emit('navigate-task', $event)"
      @navigate-context="emit('navigate-context', $event)"
      @close="emit('close')"
    />

    <div v-show="!tab">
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
      >
        <template v-if="!create" #more>
          <div class="tab-rows">
            <button
              v-for="item in tabs"
              :key="item.id"
              type="button"
              class="tab-row"
              @click="openTab(item)"
            >
              <span>{{ item.label }}</span>
              <svg class="tab-chevron" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M6 3.2 10.8 8 6 12.8"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>
        </template>
      </PhoneTaskForm>
    </div>

    <template v-if="!tab" #footer>
      <div class="contract-actions">
        <button type="button" class="ph-btn is-wood" @click="create ? emit('close') : emit('delete')">
          {{ create ? 'Cancelar' : 'Excluir' }}
        </button>
        <PhoneHeroButton :disabled="!valid" @click="emit('save')">
          {{ create ? 'Criar contrato' : 'Salvar' }}
        </PhoneHeroButton>
      </div>
    </template>
  </PhoneSheet>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, type Component } from 'vue';
import PhoneHeroButton from '~/components/phone/PhoneHeroButton.vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import PhoneSheet from '~/components/phone/PhoneSheet.vue';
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
import {
  getEffectiveStatus,
  isHabitTask,
  type KanbanColumnStatus,
} from '~/features/tasks/composables/kanbanRules';
import { playTask } from '~/composables/usePlayTask';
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
  component: Component;
}

const STATUSES: ReadonlyArray<{ value: KanbanColumnStatus; label: string }> = [
  { value: 'todo', label: 'A cumprir' },
  { value: 'doing', label: 'Em combate' },
  { value: 'done', label: 'Cumprida' },
];

const START_TAB: ContractTab = { id: 'start', label: 'Começar', component: StartHelpTab };
const { helpOf, takeRequest } = useStartHelps();

const tabs = computed<ContractTab[]>(() => [
  ...(helpOf(props.task) ? [START_TAB] : []),
  { id: 'checklist', label: 'Checklist', component: ChecklistTab },
  { id: 'pert', label: 'Tempo estimado', component: PertTab },
  ...(isHabitTask(props.task)
    ? [
        { id: 'timeline', label: 'Linha do tempo', component: HabitTimelineTab },
        { id: 'stats', label: 'Estatísticas', component: HabitStatsTab },
      ]
    : [{ id: 'context', label: 'Contexto', component: ContextTab }]),
  { id: 'history', label: 'Feedback e WOOP', component: HistoryFocusTab },
]);

const sheet = ref<InstanceType<typeof PhoneSheet> | null>(null);
// pelo botão da linha, o contrato já abre na folha "Começar"
const tab = shallowRef<ContractTab | null>(
  takeRequest(props.task) && helpOf(props.task) ? START_TAB : null,
);
const valid = ref(true);
const high = computed(() => priorityBucket(props.task.priority) === 'high');

function openTab(next: ContractTab) {
  tab.value = next;
  void nextTick(() => sheet.value?.scrollToTop());
}
/** voltar sai primeiro da folha de dentro */
function onBack() {
  if (tab.value) tab.value = null;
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

<style scoped>
.contract-seal {
  width: 40px;
  height: 40px;
  margin-right: 4px;
}

.contract-status {
  display: grid;
  gap: 8px;
  padding-top: 4px;
}

.status-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.status-chip {
  padding: 0 4px;
}

.tab-rows {
  margin-top: 16px;
}

.tab-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 48px;
  padding: 0 6px;
  border-top: 1px solid rgba(138, 98, 48, 0.36);
  color: #2b1608;
  font: 600 0.92rem var(--font-guild-body);
}

.tab-chevron {
  width: 15px;
  height: 15px;
  color: #6b4620;
}

.contract-actions {
  display: grid;
  grid-template-columns: 1fr 2fr;
  align-items: center;
  gap: 10px;
  max-width: 690px;
  margin: 0 auto;
}

.contract-status :deep(.waiting-box button) {
  min-height: 44px;
}

/* as folhas do computador rolavam por dentro do papel; aqui quem rola é a tela */
.contract-tab,
.contract-tab :deep(:is(.checklist-container, .pert-container, .subtab-body)) {
  height: auto;
  max-height: none;
  overflow: visible;
}

.contract-tab {
  padding: 0;
}

/* a letra de placa cansa em texto corrido */
.contract-tab,
.contract-tab :deep(*) {
  font-family: var(--font-guild-body) !important;
}

.contract-tab :deep(.checklist-title-row) {
  justify-content: flex-end;
}

.contract-tab :deep(.ai-gen-btn) {
  position: static;
  transform: none;
}

/* o título já está no alto da tela */
.contract-tab :deep(:is(.checklist-title, .pert-title, .context-title, .start-title)) {
  display: none;
}

.contract-tab :deep(:is(button, .quick-add-input)) {
  min-height: 44px;
}
</style>
