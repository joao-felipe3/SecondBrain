<template>
  <div key="pergaminhos-content" class="layout-container">
    <!-- Alertas ao lado direito -->
    <div class="alerts-container">
      <StudyTaskButton :task="props.task" class="zoomed-study" />
      <TaskRpgBadge :task-id="props.task?._id" :kind="props.task?.kind" />
      <TaskThreatBadge
        :due-date="isWaiting(props.task) ? undefined : props.task?.deadline"
        :status="props.task?.status"
        :kind="props.task?.kind"
      />
      <DeviationWarningAlert :task-id="props.task?._id" />
      <ValidationErrorBanner :task-id="props.task?._id" />
    </div>

    <!-- Stack de folhas (pergaminhos empilhados) -->
    <div class="zoomed-content-wrapper">
      <div class="pergaminho-stack">
        <div
          v-for="tab in tabs"
          :key="tab.id"
          class="pergaminho-folha"
          :class="{ active: activeTab === tab.id }"
          :style="getSheetVars(tab.id)"
          @click="onSheetClick(tab.id)"
          :title="activeTab === tab.id ? '' : `Abrir ${tab.label}`"
        >
          <div v-if="activeTab !== tab.id" class="peek-hint" aria-hidden="true">
            <span class="peek-label">{{ tab.label }}</span>
          </div>
          <div class="sheet-content">
            <component
              :is="tab.component"
              :task="props.task"
              :tasks="props.tasks"
              :projects="props.projects"
              :create-or-edit="props.createOrEdit"
              :key="`${tab.id}-${props.task?._id ?? props.task?.id ?? ''}`"
              @navigate-task="$emit('navigate-task', $event)"
              @navigate-context="$emit('navigate-context', $event)"
              @form-valid="onFormValid"
              @close="$emit('close')"
            />
          </div>
        </div>
      </div>

      <div class="sticky-actions">
        <v-row dense>
          <v-col cols="6" class="py-0 px-2">
            <Button label="Excluir" @click="$emit('delete')" :disabled="false" />
          </v-col>
          <v-col cols="6" class="py-0 px-2">
            <Button
              :label="props.createOrEdit === 'Create' ? 'Criar' : 'Salvar'"
              @click="$emit('edit')"
              :disabled="!isFormValid"
            />
          </v-col>
        </v-row>
      </div>

      <!-- Close button no topo direito -->
      <SvgCloseButton @close="$emit('close')" class="close-button-top" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, computed, watch, ref } from 'vue';
import { useTabNavigation } from '~/features/tasks/composables/useTabNavigation';
import type { TabConfig } from '~/features/tasks/composables/useTabNavigation';
import SvgCloseButton from '~/components/ui/svg/CloseButton.vue';
import StudyTaskButton from '~/features/academy/components/StudyTaskButton.vue';
import TaskRpgBadge from '~/features/rpg/components/TaskRpgBadge.vue';
import TaskThreatBadge from '~/features/rpg/components/TaskThreatBadge.vue';
import EditarTab from '~/features/tasks/components/tabs/EditarTab.vue';
import ChecklistTab from '~/features/tasks/components/tabs/ChecklistTab.vue';
import PertTab from '~/features/tasks/components/tabs/PertTab.vue';
import ContextTab from '~/features/tasks/components/tabs/ContextTab.vue';
import HistoryFocusTab from '~/features/tasks/components/tabs/HistoryFocusTab.vue';
import Button from '~/components/ui/svg/Button.vue';
import HabitTimelineTab from '~/features/tasks/components/tabs/HabitTimelineTab.vue';
import HabitStatsTab from '~/features/tasks/components/tabs/HabitStatsTab.vue';
import ValidationErrorBanner from '~/features/tasks/components/ui/ValidationErrorBanner.vue';
import StartHelpTab from '~/features/mirror/components/StartHelpTab.vue';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import { isWaiting } from '~/composables/utils/waiting';
import { taskKeyOf } from '~/features/mirror/utils/startHelp';
import DeviationWarningAlert from '~/features/tasks/components/ui/DeviationWarningAlert.vue';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

interface Props {
  task?: TaskLike | null;
  tasks?: TaskLike[];
  projects?: Project[];
  createOrEdit?: string;
}

const props = withDefaults(defineProps<Props>(), {
  task: () => ({}),
  tasks: () => [],
  projects: () => [],
});

const emit = defineEmits(['delete', 'close', 'edit', 'navigate-task', 'navigate-context']);

const isFormValid = ref(true);

const onFormValid = (valid: boolean) => {
  isFormValid.value = valid;
};

// Detectar se é um hábito
const isHabit = computed(() => {
  const t = props.task;
  return t?.microTaskType === 'habit' || t?.parentRecurringId || t?.recurringRule;
});

// Configuração das abas para tasks (5 abas focadas)
const taskTabs: TabConfig[] = [
  { id: 'editar', label: 'Geral', icon: '✏️', component: EditarTab },
  { id: 'checklist', label: 'Checklist', icon: '✓', component: ChecklistTab },
  { id: 'pert', label: 'Tempo estimado', icon: '⏱️', component: PertTab },
  { id: 'contexto', label: 'Contexto', icon: '🧭', component: ContextTab },
  { id: 'historico-foco', label: 'Feedback & WOOP', icon: '💬', component: HistoryFocusTab },
];

// Configuração das abas para habits
const habitTabs: TabConfig[] = [
  { id: 'editar', label: 'Geral', icon: '✏️', component: EditarTab },
  { id: 'checklist', label: 'Checklist', icon: '✓', component: ChecklistTab },
  { id: 'pert', label: 'Tempo estimado', icon: '⏱️', component: PertTab },
  { id: 'timeline', label: 'Linha do tempo', icon: '📅', component: HabitTimelineTab },
  { id: 'stats', label: 'Estatísticas', icon: '📊', component: HabitStatsTab },
  { id: 'historico-foco', label: 'Feedback & WOOP', icon: '💬', component: HistoryFocusTab },
];

// Só na tarefa que vem sendo adiada. Depois da resposta ela continua até a folha fechar, para não sumir da mão da pessoa.
const START_TAB: TabConfig = { id: 'comecar', label: 'Começar', icon: '🌱', component: StartHelpTab };
const { helpOf, takeRequest } = useStartHelps();
const showStart = ref(false);
watch(
  [() => taskKeyOf(props.task), () => !!helpOf(props.task)],
  ([id, help], [previousId]) => {
    showStart.value = help || (showStart.value && id === previousId);
  },
  { immediate: true },
);

// Tabs dinâmicas baseado no tipo
const tabs = computed(() => {
  const base = isHabit.value ? habitTabs : taskTabs;
  return showStart.value ? [base[0]!, START_TAB, ...base.slice(1)] : base;
});

const getCurrentTabs = () => tabs.value;

// Composable para navegação - inicializa com a lista atual (array)
const nav = useTabNavigation(getCurrentTabs());
const { activeTab, setActiveTab, nextTab, prevTab, initializeFromStorage, tabs: navTabs } = nav;

// Watch para resetar tab se tipo mudar (ou se a aba ativa não existir mais)
watch(tabs, (newTabs) => {
  navTabs.value = newTabs;
  if (!newTabs.find((t) => t.id === activeTab.value)) {
    setActiveTab(newTabs[0]!.id);
  }
});

defineExpose({
  nextTab,
  prevTab,
  setActiveTab,
});

const PEEK_PX = 32;
const SHEET_GAP_Y = 6;
const SHEET_ROTATE_DEG = 0.4;

const activeIndex = computed(() => {
  const currentTabs = getCurrentTabs();
  return currentTabs.findIndex((t) => t.id === activeTab.value);
});

const getPos = (tabId: string) => {
  const currentTabs = getCurrentTabs();
  const tabIndex = currentTabs.findIndex((t) => t.id === tabId);
  if (tabIndex < 0) return 0;
  const n = currentTabs.length;
  const ai = activeIndex.value < 0 ? 0 : activeIndex.value;
  return (tabIndex - ai + n) % n;
};

const getSheetVars = (tabId: string) => {
  const pos = getPos(tabId);
  const y = pos * SHEET_GAP_Y;
  const r = pos * SHEET_ROTATE_DEG;
  const x = pos === 0 ? 0 : PEEK_PX;

  return {
    zIndex: String(200 - pos),
    left: '0px',
    top: '0px',
    '--sheet-x': `${x}px`,
    '--sheet-y': `${y}px`,
    '--sheet-r': `${r}deg`,
  } as Record<string, string>;
};

const onSheetClick = (tabId: string) => {
  if (activeTab.value === tabId) return;
  setActiveTab(tabId);
};

const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return !!el.closest('input, textarea, select, [contenteditable="true"]');
};

const handleKeydown = (e: KeyboardEvent) => {
  if (isTypingTarget(e.target) || document.querySelector('.v-overlay--active')) return;
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    nextTab();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    prevTab();
  }
};

onMounted(() => {
  if (props.createOrEdit === 'Create') {
    setActiveTab(getCurrentTabs()[0]!.id);
  } else {
    initializeFromStorage();
    // a aba "Começar" só abre sozinha pelo botão da folha, e não porque foi a última usada em outra tarefa
    if (takeRequest(props.task) && showStart.value) setActiveTab(START_TAB.id);
    else if (activeTab.value === START_TAB.id) setActiveTab(getCurrentTabs()[0]!.id);
  }
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<style scoped>
.alerts-container {
  position: fixed;
  top: 4.75rem;
  left: 1.25rem;
  right: auto;
  z-index: 1000;
  pointer-events: none;
  padding: 0;
  width: min(310px, 26vw);
  max-height: calc(100vh - 8.2rem);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  font-family: 'Irish Grover', cursive;
}

.alerts-container > * {
  pointer-events: auto;
  margin: 0 !important;
}

.zoomed-study {
  align-self: flex-start;
  padding: 0.5rem 0.9rem;
  border: 1.5px solid #e4b45c;
  border-radius: 9px;
  background: linear-gradient(180deg, #2f6db3 0%, #1b4a80 100%);
  color: #fff;
  font-size: 0.95rem;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.38);
}

.alerts-container :deep(.rpg-badge) {
  margin: 0;
  padding: 0.75rem 0.9rem;
  border-radius: 12px;
  border: 1.5px solid rgba(184, 137, 58, 0.48);
  background: linear-gradient(180deg, rgba(46, 26, 12, 0.93) 0%, rgba(30, 16, 6, 0.95) 100%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
  color: #f6e7c6;
  font-size: 0.84rem;
  line-height: 1.4;
}

.alerts-container :deep(.rpg-title) {
  color: #fde68a;
  font-size: 0.96rem;
  letter-spacing: 0.02em;
}

.alerts-container :deep(.boss-pill) {
  background: rgba(185, 28, 28, 0.48);
  color: #fecaca;
  border: 1px solid rgba(248, 113, 113, 0.55);
  padding: 2px 8px;
  font-size: 0.72rem;
}

.alerts-container :deep(.rpg-flavor) {
  margin: 0.35rem 0 0.5rem;
  color: #ebd3a7;
  opacity: 0.95;
  font-size: 0.8rem;
}

.alerts-container :deep(.gate-box) {
  margin-top: 0.45rem;
  padding: 0.5rem 0.65rem;
  border-radius: 8px;
  border-left: 3px solid #f59e0b;
  background: rgba(180, 83, 9, 0.28);
  color: #fef3c7;
  font-size: 0.78rem;
}

.alerts-container :deep(.gate-title) {
  color: #fde68a;
  margin-bottom: 0.2rem;
}

.alerts-container :deep(.conjure-btn) {
  margin-top: 0.5rem;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid rgba(253, 230, 138, 0.5);
  background: rgba(184, 137, 58, 0.25);
  color: #fef3c7;
  font-family: 'Irish Grover', cursive;
  font-size: 0.78rem;
}

.alerts-container :deep(.task-threat-badge) {
  align-self: flex-start;
  padding: 0.35rem 0.75rem;
  border-radius: 9px;
  font-size: 0.82rem;
  background: linear-gradient(180deg, rgba(153, 27, 27, 0.78) 0%, rgba(110, 18, 18, 0.86) 100%);
  color: #fecaca;
  border: 1.5px solid rgba(248, 113, 113, 0.6);
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.38);
}

.alerts-container :deep(.validation-banner),
.alerts-container :deep(.deviation-alert) {
  margin: 0 !important;
  padding: 0.75rem 0.9rem !important;
  border-radius: 12px !important;
  border: 1.5px solid rgba(245, 158, 11, 0.45) !important;
  border-left: 4px solid #f59e0b !important;
  background: linear-gradient(180deg, rgba(58, 30, 10, 0.93) 0%, rgba(40, 20, 6, 0.95) 100%) !important;
  color: #fef3c7 !important;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45) !important;
  font-family: 'Irish Grover', cursive;
  font-size: 0.82rem;
}

.alerts-container :deep(.validation-banner .v-alert__underlay),
.alerts-container :deep(.deviation-alert .v-alert__underlay) {
  opacity: 0 !important;
}

.alerts-container :deep(.validation-title) {
  color: #fde68a;
  font-size: 0.9rem;
  margin-bottom: 0.25rem;
}

.alerts-container :deep(.validation-list) {
  color: #f6e7c6;
  line-height: 1.4;
}

.alerts-container :deep(.deviation-message),
.alerts-container :deep(.time-item .label) {
  color: #ebd3a7;
}

.alerts-container::-webkit-scrollbar {
  width: 5px;
}

.alerts-container::-webkit-scrollbar-thumb {
  background: rgba(184, 137, 58, 0.5);
  border-radius: 999px;
}

.zoomed-content-wrapper {
  position: absolute;
  inset: 0;
  overflow: hidden;
  padding: 1rem;
  z-index: 50;
}

/* Stack container */
.pergaminho-stack {
  position: absolute;
  inset: 1rem 1rem 0.25rem 1rem;
  overflow: visible;
  z-index: 10;
  filter: drop-shadow(0 10px 20px rgba(0, 0, 0, 0.2));
}

/* Cada folha (aba) */
.pergaminho-folha {
  position: absolute;
  inset: 0;
  background: url('/svg/old-paper-4.svg') center/100% 100% no-repeat;
  box-sizing: border-box;
  font-family: 'Irish Grover', cursive;
  cursor: pointer;
  user-select: none;
  transform-origin: top left;
  will-change: transform;
  --sheet-x: 0px;
  --sheet-y: 0px;
  --sheet-r: 0deg;
  --sheet-hover-x: -15px;
  --sheet-hover-y: -15px;
  --sheet-hover-r: 0deg;
  transform: translateX(calc(var(--sheet-x) + var(--sheet-hover-x)))
    translateY(calc(var(--sheet-y) + var(--sheet-hover-y)))
    rotate(calc(var(--sheet-r) + var(--sheet-hover-r)));
  transition:
    transform 0.5s cubic-bezier(0.25, 0.1, 0.25, 1),
    filter 0.2s ease,
    opacity 0.2s ease;
}

.pergaminho-folha:not(.active):hover {
  --sheet-hover-x: 0px;
  --sheet-hover-y: -1px;
  --sheet-hover-r: 0deg;
  filter: brightness(1.04) saturate(1.08);
}

.pergaminho-folha.active {
  filter: none;
}

.peek-hint {
  position: absolute;
  right: 0.85rem;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  pointer-events: none;
  z-index: 5;
}

.peek-label {
  font-size: 16px;
  line-height: 1.2;
  opacity: 0;
  transition: opacity 0.15s ease;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.25);
  color: black;
  background-color: #b8934a;
  padding: 0.1rem 0.5rem;
  border-radius: 4px;
}

.pergaminho-folha:not(.active):hover .peek-label {
  opacity: 0.95;
}

@media (hover: none) {
  .peek-label {
    opacity: 0.95;
  }
}

.sheet-content {
  height: 100%;
  box-sizing: border-box;
  padding: 1.5rem clamp(0.1rem, 4vw, 2.5rem) 3.4rem;
  overflow-y: auto;
  overflow-x: hidden;
}

/* Desktop: reserve espaço interno sem ampliar fontes e controles. */
@media (min-width: 769px) {
  .sheet-content {
    width: 82%;
    margin-left: 9%;
    height: 100%;
    padding-left: 0;
    padding-right: 0;
  }

  .sheet-content > * {
    min-height: 100%;
    box-sizing: border-box;
    zoom: var(--form-zoom, 1);
  }
}

/* Notebooks / telas menores: reduz o zoom interno para caber mais conteúdo no papel sem cobrir o selo nem os botões. */
@media (min-width: 769px) and (max-height: 880px), (min-width: 769px) and (max-width: 1600px) {
  .pergaminho-folha {
    --form-zoom: 0.88;
  }

  .sheet-content {
    padding-top: 1.5rem;
    padding-bottom: 3.3rem;
  }
}

@media (min-width: 769px) and (max-height: 760px), (min-width: 769px) and (max-width: 1366px) {
  .pergaminho-folha {
    --form-zoom: 0.8;
  }

  .sheet-content {
    padding-top: 1.65rem;
    padding-bottom: 3.1rem;
  }
}

/* Telas grandes: o conteúdo da folha cresce (fonte e campos) para usar o espaço, sem mudar o papel. */
@media (min-width: 1601px) and (min-height: 881px) {
  .pergaminho-folha {
    --form-zoom: 1.15;
  }
}
@media (min-width: 1800px) and (min-height: 900px) {
  .pergaminho-folha {
    --form-zoom: 1.3;
  }
}
@media (min-width: 2200px) and (min-height: 1000px) {
  .pergaminho-folha {
    --form-zoom: 1.45;
  }
}

.pergaminho-folha:not(.active) .sheet-content {
  opacity: 0;
  pointer-events: none;
}

.sheet-content::-webkit-scrollbar {
  width: 6px;
}

.sheet-content::-webkit-scrollbar-track {
  background: transparent;
}

.sheet-content::-webkit-scrollbar-thumb {
  background-color: #d4a574;
  border-radius: 3px;
}

.sheet-content::-webkit-scrollbar-thumb:hover {
  background-color: #b8934a;
}

.sticky-actions {
  position: absolute;
  left: 50%;
  bottom: 0.15rem;
  transform: translateX(-50%);
  width: min(520px, calc(100% - 3rem));
  z-index: 300;
}

/* Close button no topo */
.close-button-top {
  position: absolute;
  top: 1.2rem;
  right: 1.2rem;
  z-index: 400;
}

@media (max-width: 900px) {
  .alerts-container {
    display: none;
  }
}

/* Mobile Responsiveness */
@media (max-width: 768px) {
  .alerts-container {
    padding: 0.5rem;
  }

  .zoomed-content-wrapper {
    padding: 0.5rem;
  }

  .pergaminho-stack {
    inset: 0.5rem 0.5rem 0.2rem 0.5rem;
  }

  .pergaminho-folha {
    background-size: 100% 100%;
  }

  .sheet-content {
    padding: 1rem clamp(0.5rem, 3vw, 1.5rem) 3rem;
    font-size: 14px;
  }

  .peek-label {
    font-size: 12px;
    padding: 0.05rem 0.3rem;
  }

  .sticky-actions {
    width: min(100%, calc(100% - 1rem));
    bottom: 0.6rem;
    left: 50%;
    transform: translateX(-50%);
  }

  .close-button-top {
    top: 0.6rem;
    right: 0.6rem;
  }
}

@media (max-width: 480px) {
  .alerts-container {
    padding: 0.3rem;
  }

  .zoomed-content-wrapper {
    padding: 0.3rem;
    inset: 0;
  }

  .pergaminho-stack {
    inset: 0.3rem 0.3rem 0.15rem 0.3rem;
  }

  .sheet-content {
    padding: 0.75rem 1rem 2.5rem 1rem;
    font-size: 13px;
  }

  .peek-label {
    display: none;
  }

  .sticky-actions {
    width: calc(100% - 0.6rem);
    bottom: 0.3rem;
  }

  .close-button-top {
    top: 0.3rem;
    right: 0.3rem;
    width: 24px;
    height: 24px;
  }
}
</style>
