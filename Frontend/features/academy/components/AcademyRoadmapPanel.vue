<template>
  <article class="academy-detail">
    <header class="academy-detail-header">
      <div class="academy-detail-copy">
        <div class="academy-badges">
          <span class="academy-badge is-tutor">
            🎓 {{ track.tutor.name }} · {{ COMPLEXITY_LABELS[track.tutor.complexity] }}
          </span>
          <span class="academy-badge">
            {{ TUTOR_TONE_LABELS[track.tutor.tone] }}
          </span>
          <span class="academy-badge" :class="track.privacy.allowAi ? 'is-ai' : 'is-local'">
            {{ track.privacy.allowAi ? 'IA ativa com filtros' : '100% local' }}
          </span>
          <span v-if="linkedProjectName" class="academy-badge is-project">
            📚 Projeto: {{ linkedProjectName }}
          </span>
        </div>

        <h2>{{ track.title }}</h2>
        <p class="academy-topic"><strong>Tema:</strong> {{ track.topic }}</p>
        <p v-if="track.goal" class="academy-goal">{{ track.goal }}</p>
      </div>

      <div class="academy-detail-actions">
        <button
          v-if="track.modules.length"
          type="button"
          class="academy-btn primary"
          @click="openFocusMode(defaultFocusModuleId)"
        >
          🧘 Modo Estudo
        </button>
        <button type="button" class="academy-btn" :disabled="planning || saving" @click="$emit('plan')">
          {{
            planning ? 'Montando plano…' : track.modules.length ? 'Replanejar roadmap' : 'Gerar roadmap'
          }}
        </button>
        <button type="button" class="academy-btn" :disabled="saving" @click="$emit('edit')">
          ⚙️ Tutor e privacidade
        </button>
        <button type="button" class="academy-btn danger" :disabled="saving" @click="$emit('remove')">
          Excluir
        </button>
      </div>
    </header>

    <div class="academy-progress-card">
      <div class="academy-progress-meta">
        <span>
          <strong>{{ track.summary.completedModules }}/{{ track.summary.totalModules }}</strong>
          módulos concluídos ({{ track.summary.progressPercent }}%) ·
          {{ track.summary.resourcesCount }} links · {{ track.summary.summariesCount }} resumos
        </span>
        <span>
          Restante: <strong>{{ formatStudyDuration(track.summary.remainingMinutes) }}</strong> · Ritmo:
          {{ track.weeklyHours }}h/sem
        </span>
      </div>
      <div
        class="academy-progress-bar"
        role="progressbar"
        :aria-valuenow="track.summary.progressPercent"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <span :style="{ width: `${track.summary.progressPercent}%` }" />
      </div>
    </div>

    <nav class="academy-tabs" role="tablist" aria-label="Áreas da trilha de estudo">
      <button
        v-for="tab in TABS"
        :key="tab.id"
        type="button"
        role="tab"
        class="academy-tab-btn"
        :class="{ 'is-active': activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        @click="selectTab(tab.id)"
      >
        <span aria-hidden="true">{{ tab.icon }}</span>
        <span>{{ tab.label }}</span>
      </button>
    </nav>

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
      :track="track"
      @practice-changed="$emit('practice-changed')"
    />

    <AcademyQuizTab
      v-else-if="activeTab === 'quiz'"
      :track="track"
      @practice-changed="$emit('practice-changed')"
    />

    <AcademyProgressTab v-else :track="track" />

    <AcademyStudyMode
      v-if="focusModeModuleId"
      :track="track"
      :initial-module-id="focusModeModuleId"
      @close="focusModeModuleId = null"
      @complete-module="(modId) => $emit('update-module', modId, 'completed')"
      @session-logged="$emit('refresh-track')"
    />
  </article>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  COMPLEXITY_LABELS,
  TUTOR_TONE_LABELS,
  formatStudyDuration,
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
import AcademyStudyMode from './AcademyStudyMode.vue';
import AcademySummaryTab from './AcademySummaryTab.vue';
import AcademyTutorChatTab from './AcademyTutorChatTab.vue';

type WorkspaceTab = 'roadmap' | 'research' | 'summary' | 'chat' | 'flashcards' | 'quiz' | 'progress';

const TABS: readonly { id: WorkspaceTab; icon: string; label: string }[] = [
  { id: 'roadmap', icon: '🗺️', label: 'Roadmap' },
  { id: 'research', icon: '📚', label: 'Curadoria e Pesquisa' },
  { id: 'summary', icon: '💡', label: 'Resumos e Analogias' },
  { id: 'chat', icon: '💬', label: 'Chat com o Tutor' },
  { id: 'flashcards', icon: '🃏', label: 'Flashcards e Revisão' },
  { id: 'quiz', icon: '🎯', label: 'Quizzes e Drills' },
  { id: 'progress', icon: '🌳', label: 'Progresso e Exportação' },
];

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
const selectedModuleId = ref<string>(props.track.modules[0]?.id ?? '');
const focusModeModuleId = ref<string | null>(null);

const defaultFocusModuleId = computed(
  () =>
    props.track.modules.find((mod) => mod.status !== 'completed')?.id ??
    props.track.modules[0]?.id ??
    '',
);

function openFocusMode(moduleId: string) {
  if (!moduleId) return;
  selectedModuleId.value = moduleId;
  focusModeModuleId.value = moduleId;
}

watch(
  () => props.track.id,
  () => {
    selectedModuleId.value = props.track.modules[0]?.id ?? '';
  },
);

watch(
  () => props.track.modules,
  (mods) => {
    if (mods.length && !mods.some((m) => m.id === selectedModuleId.value)) {
      selectedModuleId.value = mods[0]!.id;
    }
  },
);

const selectedModule = computed(
  () =>
    props.track.modules.find((mod) => mod.id === selectedModuleId.value) ??
    props.track.modules[0] ??
    null,
);

function selectTab(tab: WorkspaceTab) {
  activeTab.value = tab;
  if (tab === 'chat') emit('open-chat');
}

function studyModule(moduleId: string) {
  selectedModuleId.value = moduleId;
  activeTab.value = 'summary';
}
</script>
