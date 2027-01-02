<template>
  <RoomWait v-if="isPhone === null" desktop="academy/academia-salao" phone="academy-room" />
  <main v-else class="academy-page" :class="{ 'is-mobile': isPhone }">
    <div class="academy-stage">
      <PhoneAcademyTop
        v-if="isPhone"
        :tracks="tracks"
        :active-id="activeTrack?.id ?? null"
        :due-counts="dueCounts"
        :loading="loading"
        @select="selectTrack"
        @create="openCreate"
      />
      <template v-else>
        <h1 class="academy-sr">Academia dos Sábios</h1>
        <div class="academy-scenery">
          <img class="academy-art" :src="ART" alt="" decoding="async" />
        </div>

        <div class="academy-shelves">
          <AcademyShelf
            :tracks="tracks"
            :active-id="activeTrack?.id ?? null"
            :due-counts="dueCounts"
            @select="selectTrack"
          />
          <button
            type="button"
            class="pt-btn academy-new-track"
            aria-label="Nova trilha"
            @click="openCreate"
          >
            + Nova trilha
          </button>
          <p v-if="loading" class="academy-shelf-note" role="status">Carregando trilhas…</p>
        </div>
      </template>

      <AcademyRoadmapPanel
        v-if="activeTrack"
        :key="activeTrack.id"
        :track="activeTrack"
        :linked-project-name="linkedProjectName"
        :opening="opening?.trackId === activeTrack.id ? opening : null"
        :track-project="trackProject"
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
        :asked-module="askedModule"
        :error="error"
        @opened="opening = null"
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

      <section v-else-if="!loading" class="academy-first" :class="{ vel: !isPhone }">
        <div class="vel-head"><h2>Escolha um tema para dominar</h2></div>
        <p class="vel-empty">
          Cada trilha tem seu próprio tutor, chaves de privacidade, pré-requisitos, links, resumos e
          conversa.
        </p>
        <div class="vel-acts">
          <button type="button" :class="isPhone ? 'ph-btn' : 'pt-btn is-primary'" @click="openCreate">
            Criar primeira trilha
          </button>
        </div>
      </section>
    </div>

    <NuxtLink v-if="!isPhone" to="/city" class="academy-back">Mapa de Athenodora</NuxtLink>

    <!-- o formulário do celular mostra o aviso na própria página -->
    <p v-if="error && !(isPhone && trackForm)" class="academy-alert" role="alert">{{ error }}</p>

    <template v-if="trackForm">
      <PhoneAcademyForm
        v-if="isPhone"
        :track="trackForm.track"
        :first-section="trackForm.section"
        :projects="projectOptions"
        :saving="saving"
        :error="error"
        @cancel="trackForm = null"
        @save="onSaveTrack"
      />
      <AcademyTrackForm
        v-else
        :track="trackForm.track"
        :projects="projectOptions"
        :saving="saving"
        @cancel="trackForm = null"
        @save="onSaveTrack"
      />
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import RoomWait from '~/components/phone/RoomWait.vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import { useApiFetch } from '~/composables/useApiFetch';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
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
import { useTrackProject } from '../composables/useStudyProject';
import AcademyRoadmapPanel, { type TrackOpening } from './AcademyRoadmapPanel.vue';
import type { WorkspaceTab } from './academyTabs';
import AcademyShelf from './AcademyShelf.vue';
import AcademyTrackForm from './AcademyTrackForm.vue';
import PhoneAcademyForm, { type TrackFormSection } from './PhoneAcademyForm.vue';
import PhoneAcademyTop from './PhoneAcademyTop.vue';

const props = withDefaults(
  defineProps<{
    firstTrackId?: string;
    firstModuleId?: string;
    firstTool?: WorkspaceTab;
    /** A trilha pedida no endereço, com o roteiro aberto num módulo; um objeto novo a cada pedido. */
    target?: { trackId: string; moduleId: string };
  }>(),
  { firstTrackId: '', firstModuleId: '', firstTool: undefined, target: undefined },
);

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
if (props.firstTrackId) activeTrackId.value = props.firstTrackId;
/** o que abrir assim que a trilha pedida carregar; só vale uma vez */
const opening = shallowRef<TrackOpening | null>(
  props.firstTrackId && (props.firstModuleId || props.firstTool)
    ? { trackId: props.firstTrackId, moduleId: props.firstModuleId, tool: props.firstTool }
    : null,
);
const { trackProject, reload: reloadTrackProject } = useTrackProject(activeTrack);

const ART = '/imagens/academy/academia-salao.webp';
const { get } = useApiFetch();
const { isPhone } = usePhoneLayout();
const projectOptions = ref<Array<{ id: string; name: string }>>([]);
const dueCounts = ref<Record<string, number>>({});
/** o formulário aberto: sem trilha, é uma nova */
const trackForm = shallowRef<{ track: StudyTrack | null; section?: TrackFormSection } | null>(null);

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

const askedModule = shallowRef<{ id: string } | null>(null);
async function showTarget() {
  const { trackId, moduleId } = props.target ?? {};
  if (!trackId) return;
  // a arquivada não vem na lista
  if (!tracks.value.some(({ id }) => id === trackId)) await refreshTrack(trackId);
  activeTrackId.value = trackId;
  askedModule.value = moduleId ? { id: moduleId } : null;
}
watch(
  () => props.target,
  // com a lista a caminho, quem a carrega mostra o pedido depois
  () => void (loading.value || showTarget()),
);

function selectTrack(id: string) {
  activeTrackId.value = id;
}

function openCreate() {
  trackForm.value = { track: null };
}

function openEdit(section?: TrackFormSection) {
  if (activeTrack.value) trackForm.value = { track: activeTrack.value, section };
}

async function onSaveTrack(payload: StudyTrackPayload, autoPlan: boolean) {
  const opened = trackForm.value;
  const result = opened?.track
    ? await updateTrack(opened.track.id, payload)
    : await createTrack(payload, autoPlan);
  // enquanto salvava, a pessoa pode ter saído e aberto outro formulário
  if (result && trackForm.value === opened) trackForm.value = null;
}

async function onGeneratePlan() {
  const track = activeTrack.value;
  if (!track) return;
  const ok =
    !track.modules.length ||
    (await askConfirm({
      title: 'Replanejar o roteiro?',
      message:
        'Ficam os módulos do projeto, os concluídos, os em andamento e os que têm links, resumos, notas, cartões ou quizzes. Os que ainda não têm nada podem ser trocados, inclusive os criados à mão.',
      confirmText: 'Replanejar',
    }));
  if (ok) await generatePlan(track.id, true);
}

async function onRemoveTrack() {
  const track = activeTrack.value;
  if (!track) return;
  const ok = await askConfirm({
    title: 'Excluir a trilha?',
    message: `"${track.title}" sai da estante com o roteiro, os links, os resumos e os cartões dela. Não dá para desfazer.${
      track.modules.some((mod) => mod.link) ? ' As tarefas do projeto continuam lá.' : ''
    }`,
    confirmText: 'Excluir',
    danger: true,
  });
  if (ok) await deleteTrack(track.id);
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
  // a sessão de agora há pouco já entrou no tempo do projeto
  await reloadTrackProject();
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
  if (props.target) activeTrackId.value = props.target.trackId;
  void loadTracks().then(showTarget);
  void loadDeepResearchStatus();
  void loadOptionalProjects();
  void loadDueCounts();
});
</script>

<style src="./AcademyHall.css"></style>
<style src="./AcademyRoom.css"></style>
<style src="./AcademySheet.css"></style>
