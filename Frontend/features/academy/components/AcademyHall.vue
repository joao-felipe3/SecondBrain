<template>
  <main class="academy-page">
    <div class="academy-shell">
      <header class="academy-header">
        <div>
          <p class="academy-eyebrow">Athenodora · Academia dos Sábios</p>
          <h1>Academia dos Sábios</h1>
          <p class="academy-subtitle">
            Configure tutores especializados, cure conteúdos, gere resumos, revise com flashcards SM-2,
            pratique com quizzes e tire dúvidas direto com seu tutor.
          </p>
        </div>

        <div class="academy-header-actions">
          <button type="button" class="academy-btn primary" @click="openCreate">+ Nova trilha</button>
          <NuxtLink to="/city" class="academy-btn ghost"> ← Mapa de Athenodora </NuxtLink>
        </div>
      </header>

      <p v-if="error" class="academy-alert" role="alert">
        {{ error }}
      </p>

      <div class="academy-layout">
        <aside class="academy-rail" aria-label="Suas trilhas de estudo">
          <div class="academy-rail-head">
            <h2>Trilhas</h2>
            <span>{{ tracks.length }} {{ tracks.length === 1 ? 'trilha' : 'trilhas' }}</span>
          </div>

          <p v-if="loading" class="academy-empty-inline" role="status">Carregando trilhas…</p>

          <p v-else-if="!tracks.length" class="academy-empty-inline">
            Nenhuma trilha criada ainda. Comece configurando seu primeiro tutor.
          </p>

          <ul v-else class="academy-track-list">
            <li v-for="item in tracks" :key="item.id">
              <button
                type="button"
                class="academy-track-item"
                :class="{ 'is-active': activeTrack?.id === item.id }"
                @click="selectTrack(item.id)"
              >
                <strong>{{ item.title }}</strong>
                <small>
                  {{ item.tutor.name }} · {{ item.summary.completedModules }}/{{
                    item.summary.totalModules
                  }}
                  módulos
                </small>
                <span v-if="(dueCounts[item.id] ?? 0) > 0" class="academy-due-pill">
                  🃏 {{ dueCounts[item.id] }} para revisar
                </span>
                <div class="academy-track-mini-bar" aria-hidden="true">
                  <span :style="{ width: `${item.summary.progressPercent}%` }" />
                </div>
              </button>
            </li>
          </ul>
        </aside>

        <AcademyRoadmapPanel
          v-if="activeTrack"
          :track="activeTrack"
          :linked-project-name="linkedProjectName"
          :saving="saving"
          :planning="planning"
          :curating="curating"
          :researching="researching"
          :summarizing="summarizing"
          :chat-loading="chatLoading"
          :chat-sending="chatSending"
          :plan-notice="planNotice"
          :curation-guide="curationGuide"
          :summary-notice="summaryNotice"
          :deep-research-status="deepResearchStatus"
          :messages="messages"
          @plan="onGeneratePlan"
          @edit="openEdit"
          @remove="onRemoveTrack"
          @add-module="onAddModule"
          @update-module="onUpdateModule"
          @remove-module="onRemoveModule"
          @reorder-modules="onReorderModules"
          @update-prereq="onUpdatePrerequisite"
          @curate="onCurateModule"
          @add-resource="onAddResource"
          @remove-resource="onRemoveResource"
          @start-deep="onStartDeepResearch"
          @resume-deep="onResumeDeepResearch"
          @refresh-track="onRefreshTrack"
          @generate-summary="onGenerateSummary"
          @ask-tutor="onAskTutor"
          @clear-chat="onClearChat"
          @open-chat="onOpenChat"
          @practice-changed="loadDueCounts"
        />

        <section v-else class="academy-empty-stage">
          <p class="academy-eyebrow">Primeiros passos</p>
          <h2>Escolha um tema para dominar</h2>
          <p>
            Cada trilha tem seu próprio tutor, chaves de privacidade para escolher o que vai à IA,
            checagem de pré-requisitos, curadoria de links, resumos em múltiplos níveis e chat integrado.
          </p>
          <button type="button" class="academy-btn primary" @click="openCreate">
            + Criar primeira trilha de estudo
          </button>
        </section>
      </div>
    </div>

    <AcademyTrackForm
      v-if="formOpen"
      :track="editingTrack"
      :projects="projectOptions"
      :saving="saving"
      @cancel="formOpen = false"
      @save="onSaveTrack"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import type {
  AddStudyModulePayload,
  AddStudyResourcePayload,
  PrerequisiteStatus,
  StudyModuleStatus,
  StudySummaryDepth,
  StudyTrack,
  StudyTrackPayload,
} from '../academy.types';
import { useAcademy } from '../composables/useAcademy';
import AcademyRoadmapPanel from './AcademyRoadmapPanel.vue';
import AcademyTrackForm from './AcademyTrackForm.vue';

interface ProjectOptionRaw {
  _id?: string;
  id?: string;
  name?: string;
  kind?: string;
}

const {
  tracks,
  activeTrackId,
  activeTrack,
  loading,
  saving,
  planning,
  curating,
  researching,
  summarizing,
  chatLoading,
  chatSending,
  error,
  planNotice,
  curationGuide,
  summaryNotice,
  deepResearchStatus,
  messages,
  loadTracks,
  refreshTrack,
  loadDeepResearchStatus,
  createTrack,
  updateTrack,
  deleteTrack,
  generatePlan,
  addModule,
  updateModule,
  removeModule,
  reorderModules,
  updatePrerequisite,
  curateModule,
  addResource,
  removeResource,
  startDeepResearch,
  resumeDeepResearch,
  generateSummary,
  loadMessages,
  askTutor,
  clearMessages,
} = useAcademy();

const { get } = useApiFetch();
const projectOptions = ref<Array<{ id: string; name: string }>>([]);
const dueCounts = ref<Record<string, number>>({});
const formOpen = ref(false);
const editingTrack = ref<StudyTrack | null>(null);

const linkedProjectName = computed(() => {
  const id = activeTrack.value?.projectId;
  if (!id) return null;
  return projectOptions.value.find((p) => p.id === id)?.name ?? null;
});

watch(
  () => activeTrack.value?.id,
  (nextId) => {
    if (nextId) void loadMessages(nextId);
  },
);

function selectTrack(id: string) {
  activeTrackId.value = id;
}

function openCreate() {
  editingTrack.value = null;
  formOpen.value = true;
}

function openEdit() {
  if (!activeTrack.value) return;
  editingTrack.value = activeTrack.value;
  formOpen.value = true;
}

async function onSaveTrack(payload: StudyTrackPayload, autoPlan: boolean) {
  const result = editingTrack.value
    ? await updateTrack(editingTrack.value.id, payload)
    : await createTrack(payload, autoPlan);
  if (result) formOpen.value = false;
}

async function onGeneratePlan() {
  if (!activeTrack.value) return;
  await generatePlan(activeTrack.value.id, true);
}

async function onRemoveTrack() {
  if (!activeTrack.value) return;
  await deleteTrack(activeTrack.value.id);
}

async function onAddModule(payload: AddStudyModulePayload) {
  if (!activeTrack.value) return;
  await addModule(activeTrack.value.id, payload);
}

async function onUpdateModule(moduleId: string, status: StudyModuleStatus) {
  if (!activeTrack.value) return;
  await updateModule(activeTrack.value.id, moduleId, { status });
}

async function onRemoveModule(moduleId: string) {
  if (!activeTrack.value) return;
  await removeModule(activeTrack.value.id, moduleId);
}

async function onReorderModules(moduleIds: string[]) {
  if (!activeTrack.value) return;
  await reorderModules(activeTrack.value.id, moduleIds);
}

async function onUpdatePrerequisite(prerequisiteId: string, status: PrerequisiteStatus) {
  if (!activeTrack.value) return;
  await updatePrerequisite(activeTrack.value.id, prerequisiteId, status);
}

async function onCurateModule(moduleId: string) {
  if (!activeTrack.value) return;
  await curateModule(activeTrack.value.id, moduleId);
}

async function onAddResource(moduleId: string, payload: AddStudyResourcePayload) {
  if (!activeTrack.value) return;
  await addResource(activeTrack.value.id, moduleId, payload);
}

async function onRemoveResource(moduleId: string, resourceId: string) {
  if (!activeTrack.value) return;
  await removeResource(activeTrack.value.id, moduleId, resourceId);
}

async function onStartDeepResearch() {
  if (!activeTrack.value) return;
  await startDeepResearch(activeTrack.value.id);
}

async function onResumeDeepResearch() {
  if (!activeTrack.value) return;
  await resumeDeepResearch(activeTrack.value.id);
}

async function onRefreshTrack() {
  if (!activeTrack.value) return;
  await refreshTrack(activeTrack.value.id);
}

async function onGenerateSummary(moduleId: string, depth: StudySummaryDepth) {
  if (!activeTrack.value) return;
  await generateSummary(activeTrack.value.id, moduleId, depth);
}

async function onAskTutor(payload: { question: string; moduleId: string | null; useWeb: boolean }) {
  if (!activeTrack.value) return;
  await askTutor(activeTrack.value.id, payload);
}

async function onClearChat() {
  if (!activeTrack.value) return;
  await clearMessages(activeTrack.value.id);
}

function onOpenChat() {
  if (activeTrack.value) void loadMessages(activeTrack.value.id);
}

async function loadOptionalProjects() {
  try {
    const raw = await get<ProjectOptionRaw[]>('/projects');
    if (!Array.isArray(raw)) return;
    projectOptions.value = raw
      .filter((item) => item.kind !== 'routine' && item.name)
      .map((item) => ({ id: String(item._id ?? item.id ?? ''), name: String(item.name) }))
      .filter((item) => item.id);
  } catch {
    // vínculo com projeto é opcional
  }
}

async function loadDueCounts() {
  try {
    const raw = await get<Record<string, number>>('/academy/review/due-counts');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      dueCounts.value = raw;
    }
  } catch {
    // badge de revisão é opcional
  }
}

onMounted(() => {
  void loadTracks();
  void loadDeepResearchStatus();
  void loadOptionalProjects();
  void loadDueCounts();
});
</script>

<style src="./AcademyHall.css"></style>
