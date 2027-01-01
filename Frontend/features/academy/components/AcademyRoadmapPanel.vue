<template>
  <section class="academy-desk" :aria-label="`Trilha ${track.title}`">
    <PhoneAcademyIndex
      v-if="isPhone"
      :track="track"
      :planning="planning"
      :has-messages="messages.length > 0"
      :visit="visit"
      @open="openTool"
      @focus="openFocusMode"
      @plan="$emit('plan')"
      @adjust="menuOpen = true"
    />

    <AcademyVellum
      v-else
      :key="`${track.id}-${activeTab}-${visit}`"
      :tab="activeTab"
      :track="track"
      :selected-module="selectedModule"
      :messages="messages"
      :planning="planning"
      :curating="curating"
      :summarizing="summarizing"
      :chat-sending="chatSending"
      @open="openSheet"
      @focus="openFocusMode(defaultFocusModuleId)"
      @plan="$emit('plan')"
      @curate="$emit('curate', $event)"
      @generate="(modId, depth) => $emit('generate-summary', modId, depth)"
      @ask="$emit('ask-tutor', $event)"
    >
      <template #tutor>
        <div class="vel-tutor" @keydown.esc="menuOpen = false">
          <button type="button" class="vel-tag" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
            {{ track.tutor.name }} <span aria-hidden="true">▾</span>
          </button>
          <div v-if="menuOpen" class="vel-menu" @click="menuOpen = false">
            <p>
              {{ TUTOR_TONE_LABELS[track.tutor.tone] }} ·
              {{ COMPLEXITY_LABELS[track.tutor.complexity] }} ·
              {{ track.privacy.allowAi ? 'IA ativa com filtros' : '100% local' }}
              <template v-if="linkedProjectName"> · Projeto: {{ linkedProjectName }}</template>
            </p>
            <button type="button" :disabled="saving" @click="$emit('edit')">Tutor e privacidade</button>
            <button type="button" :disabled="planning || saving" @click="$emit('plan')">
              {{
                planning
                  ? 'Montando plano…'
                  : track.modules.length
                    ? 'Replanejar roadmap'
                    : 'Gerar roadmap'
              }}
            </button>
            <button type="button" class="is-danger" :disabled="saving" @click="$emit('remove')">
              Excluir trilha
            </button>
          </div>
        </div>
      </template>
    </AcademyVellum>

    <nav v-if="!isPhone" class="academy-ribbons" role="tablist" aria-label="Áreas da trilha de estudo">
      <button
        v-for="tab in ACADEMY_TABS"
        :key="tab.id"
        type="button"
        role="tab"
        class="academy-ribbon"
        :class="{ 'is-active': activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        :title="tab.title"
        @click="selectTab(tab.id)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="tab.path" /></svg>
        <span>{{ tab.label }}</span>
      </button>
    </nav>

    <PhoneAcademyAdjust
      v-if="isPhone && menuOpen"
      :track="track"
      :linked-project-name="linkedProjectName"
      :saving="saving"
      :planning="planning"
      @close="menuOpen = false"
      @edit="fromMenu('edit')"
      @plan="fromMenu('plan')"
      @remove="fromMenu('remove')"
    />

    <PhoneAcademyPage
      v-if="isPhone && sheetOpen && activeTab === 'summary'"
      ref="page"
      title="Resumos"
      :sub="track.title"
      @close="closeSheet"
    >
      <PhoneAcademySummary
        :track="track"
        :selected-module="selectedModule"
        :summarizing="summarizing"
        :summary-notice="summaryNotice"
        @select-module="selectedModuleId = $event"
        @generate="(modId, depth) => $emit('generate-summary', modId, depth)"
        @turned="page?.scrollToTop()"
      />
    </PhoneAcademyPage>

    <div v-else-if="sheetOpen" class="academy-veil" @click.self="closeSheet" @keydown.esc="closeSheet">
      <article class="academy-sheet" role="dialog" aria-modal="true" :aria-label="currentTab.title">
        <header class="sheet-head">
          <div>
            <h2>{{ currentTab.title }}</h2>
            <p>
              {{ track.title }} · {{ track.topic
              }}<template v-if="track.goal"> · {{ track.goal }}</template>
            </p>
          </div>
          <button type="button" class="sheet-close" aria-label="Fechar a folha" @click="closeSheet">
            ✕
          </button>
        </header>
        <div class="sheet-body">
          <AcademyRoadmapTab
            v-if="activeTab === 'roadmap'"
            :track="track"
            :saving="saving"
            :plan-notice="planNotice"
            @add-module="$emit('add-module', $event)"
            @update-module="(modId, status) => $emit('update-module', modId, status)"
            @remove-module="$emit('remove-module', $event)"
            @reorder-modules="$emit('reorder-modules', $event)"
            @update-prereq="(preId, status) => $emit('update-prereq', preId, status)"
            @study-module="studyModule"
            @focus-module="openFocusMode"
          />

          <AcademyResearchTab
            v-else-if="activeTab === 'research'"
            :track="track"
            :selected-module="selectedModule"
            :deep-research-status="deepResearchStatus"
            :curation-guide="curationGuide"
            :curating="curating"
            :researching="researching"
            :saving="saving"
            @select-module="selectedModuleId = $event"
            @curate="$emit('curate', $event)"
            @add-resource="(modId, payload) => $emit('add-resource', modId, payload)"
            @remove-resource="(modId, resId) => $emit('remove-resource', modId, resId)"
            @start-deep="$emit('start-deep')"
            @resume-deep="$emit('resume-deep')"
            @refresh-track="$emit('refresh-track')"
            @open-settings="$emit('edit')"
          />

          <AcademySummaryTab
            v-else-if="activeTab === 'summary'"
            :track="track"
            :selected-module="selectedModule"
            :summarizing="summarizing"
            :summary-notice="summaryNotice"
            @select-module="selectedModuleId = $event"
            @generate="(modId, depth) => $emit('generate-summary', modId, depth)"
          />

          <AcademyTutorChatTab
            v-else-if="activeTab === 'chat'"
            :track="track"
            :selected-module="selectedModule"
            :messages="messages"
            :chat-loading="chatLoading"
            :chat-sending="chatSending"
            :saving="saving"
            @ask="$emit('ask-tutor', $event)"
            @clear="$emit('clear-chat')"
          />

          <AcademyFlashcardsTab
            v-else-if="activeTab === 'flashcards'"
            :initial-view="deckView"
            :track="track"
            @practice-changed="$emit('practice-changed')"
          />

          <AcademyQuizTab
            v-else-if="activeTab === 'quiz'"
            :track="track"
            @practice-changed="$emit('practice-changed')"
          />

          <AcademyProgressTab v-else :track="track" />
        </div>
      </article>
    </div>

    <AcademyStudyMode
      v-if="focusModeModuleId"
      :track="track"
      :initial-module-id="focusModeModuleId"
      @close="focusModeModuleId = null"
      @complete-module="(modId) => $emit('update-module', modId, 'completed')"
      @session-logged="$emit('refresh-track')"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import {
  COMPLEXITY_LABELS,
  TUTOR_TONE_LABELS,
  currentModuleIndex,
  type AddStudyModulePayload,
  type AddStudyResourcePayload,
  type DeepResearchStatus,
  type PrerequisiteStatus,
  type StudyModuleStatus,
  type StudySummaryDepth,
  type StudyTrack,
  type TutorMessage,
} from '../academy.types';
import AcademyFlashcardsTab from './AcademyFlashcardsTab.vue';
import AcademyProgressTab from './AcademyProgressTab.vue';
import AcademyQuizTab from './AcademyQuizTab.vue';
import AcademyResearchTab from './AcademyResearchTab.vue';
import AcademyRoadmapTab from './AcademyRoadmapTab.vue';
import AcademyVellum from './AcademyVellum.vue';
import { ACADEMY_TABS, type WorkspaceTab } from './academyTabs';
import AcademyStudyMode from './AcademyStudyMode.vue';
import AcademySummaryTab from './AcademySummaryTab.vue';
import AcademyTutorChatTab from './AcademyTutorChatTab.vue';
import PhoneAcademyAdjust from './PhoneAcademyAdjust.vue';
import PhoneAcademyIndex from './PhoneAcademyIndex.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';
import PhoneAcademySummary from './PhoneAcademySummary.vue';

const props = defineProps<{
  track: StudyTrack;
  linkedProjectName: string | null;
  saving: boolean;
  planning: boolean;
  curating: boolean;
  researching: boolean;
  summarizing: boolean;
  chatLoading: boolean;
  chatSending: boolean;
  planNotice: string | null;
  curationGuide: string | null;
  summaryNotice: string | null;
  deepResearchStatus: DeepResearchStatus | null;
  messages: TutorMessage[];
}>();

const emit = defineEmits<{
  plan: [];
  edit: [];
  remove: [];
  'add-module': [payload: AddStudyModulePayload];
  'update-module': [moduleId: string, status: StudyModuleStatus];
  'remove-module': [moduleId: string];
  'reorder-modules': [moduleIds: string[]];
  'update-prereq': [prerequisiteId: string, status: PrerequisiteStatus];
  curate: [moduleId: string];
  'add-resource': [moduleId: string, payload: AddStudyResourcePayload];
  'remove-resource': [moduleId: string, resourceId: string];
  'start-deep': [];
  'resume-deep': [];
  'refresh-track': [];
  'generate-summary': [moduleId: string, depth: StudySummaryDepth];
  'ask-tutor': [payload: { question: string; moduleId: string | null; useWeb: boolean }];
  'clear-chat': [];
  'open-chat': [];
  'practice-changed': [];
}>();

const activeTab = ref<WorkspaceTab>('roadmap');
/** o módulo de agora; com a trilha concluída, o primeiro */
const defaultFocusModuleId = computed(() => {
  const mods = props.track.modules;
  return (mods[currentModuleIndex(mods)] ?? mods[0])?.id ?? '';
});
const selectedModuleId = ref<string>(defaultFocusModuleId.value);
const focusModeModuleId = ref<string | null>(null);

function openFocusMode(moduleId: string) {
  if (!moduleId) return;
  selectedModuleId.value = moduleId;
  focusModeModuleId.value = moduleId;
}

watch(
  () => props.track.id,
  () => {
    selectedModuleId.value = defaultFocusModuleId.value;
  },
);

watch(
  () => props.track.modules,
  (mods) => {
    if (mods.length && !mods.some((m) => m.id === selectedModuleId.value)) {
      selectedModuleId.value = defaultFocusModuleId.value;
    }
  },
);

const selectedModule = computed(
  () =>
    props.track.modules.find((mod) => mod.id === selectedModuleId.value) ??
    props.track.modules[0] ??
    null,
);

const { isPhone } = usePhoneLayout();
const sheetOpen = ref(false);
const menuOpen = ref(false);
const page = ref<InstanceType<typeof PhoneAcademyPage> | null>(null);
const deckView = ref<'review' | 'deck'>('review');
/** Muda quando a folha fecha, para o velino (ou o índice do celular) reler o que foi alterado nela. */
const visit = ref(0);
const currentTab = computed(() => ACADEMY_TABS.find((tab) => tab.id === activeTab.value)!);

function selectTab(tab: WorkspaceTab) {
  activeTab.value = tab;
  menuOpen.value = false;
  if (tab === 'chat') emit('open-chat');
}

function openSheet(view?: 'review' | 'deck') {
  deckView.value = view ?? 'review';
  sheetOpen.value = true;
}

/** no celular a ferramenta abre direto na página dela, sem o resumo do velino antes */
function openTool(tab: WorkspaceTab) {
  selectTab(tab);
  openSheet();
}

function fromMenu(action: 'edit' | 'plan' | 'remove') {
  menuOpen.value = false;
  if (action === 'edit') emit('edit');
  else if (action === 'plan') emit('plan');
  else emit('remove');
}

function closeSheet() {
  sheetOpen.value = false;
  visit.value += 1;
}

function studyModule(moduleId: string) {
  selectedModuleId.value = moduleId;
  activeTab.value = 'summary';
}
</script>
