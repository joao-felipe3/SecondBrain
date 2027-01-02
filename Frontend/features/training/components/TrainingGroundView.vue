<template>
  <div>
    <template v-if="isPhone">
      <PhoneTrainingHome
        :week="microcycle"
        :week-start="weekStart"
        :impact="dayImpact"
        :analytics="analytics"
        :macrocycles="macrocycles"
        :exercises="exercises"
        :pain-logs="painLogs"
        :draft="activeDraft"
        :queued="queuedSessionsCount"
        :loading="loading"
        :busy="busy"
        @open="openTool"
        @start="handleStartPlanned"
        @free="handleStartFree"
        @resume="working = true"
        @rest-day="markRestDayDone"
      />
      <!-- o que deu certo vem antes: um carregamento que falhou depois de guardar o treino não pode parecer que ele se perdeu -->
      <button
        v-if="!working && !tool && (activeNotice || activeError)"
        type="button"
        class="training-note"
        :class="{ 'is-error': !activeNotice }"
        :role="activeNotice ? 'status' : 'alert'"
        @click="clearNotes"
      >
        {{ activeNotice ?? activeError }} <span aria-label="Fechar aviso">✕</span>
      </button>
      <PhoneWorkout
        v-if="working && activeDraft"
        :draft="activeDraft"
        :catalog="exercises"
        :suggestions="suggestions"
        :guidance="lastPainGuidance"
        :rest-left="restRemainingSec"
        :rest-total="restTotalSec"
        :offline="isOffline"
        :busy="sessionBusy"
        :error="sessionError"
        @close="closeWorkout"
        @update-draft="updateDraft"
        @accept-progression="acceptProgression"
        @dismiss-progression="dismissProgression"
        @substitute-exercise="substituteExercise"
        @add-exercise="addExerciseToDraft"
        @start-rest="startRest"
        @add-rest="addRestSeconds"
        @skip-rest="skipRest"
        @report-pain="reportPain"
        @finish="finishOnPhone"
        @discard="discardOnPhone"
      />
    </template>

    <!-- no celular, cada ferramenta abre numa página por cima; no computador as abas ficam todas aqui -->
    <component :is="isPhone ? PhoneAcademyPage : 'main'" v-if="isPhone === false || tool" v-bind="frame">
      <header v-if="!isPhone" class="hero-house-header">
        <div class="hero-house-title-wrap">
          <NuxtLink to="/city" class="kitchen-back-link">← Athenodora</NuxtLink>
          <h1>⚔️ Campo de Treino</h1>
          <p class="hero-house-subtitle">
            Planeje ciclos com semana leve, treine na academia sem depender de internet, acompanhe sua
            evolução com progressão visível e cuide do corpo sem culpa.
          </p>
        </div>

        <div class="hero-house-wings">
          <NuxtLink to="/home" class="wing-pill is-open" style="text-decoration: none">
            🍳 Cozinha →
          </NuxtLink>
        </div>
      </header>

      <div v-if="activeNotice" class="kitchen-banner is-notice" role="status">{{ activeNotice }}</div>
      <div v-if="activeError" class="kitchen-banner is-error" role="alert">{{ activeError }}</div>

      <nav v-if="!isPhone" class="kitchen-tabs" role="tablist" aria-label="Seções do Campo de Treino">
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          :class="{ 'is-active': activeTab === 'micro' }"
          :aria-selected="activeTab === 'micro'"
          @click="activeTab = 'micro'"
        >
          📅 Microciclo da Semana ({{ microcycle?.sessions.length ?? 0 }})
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          :class="{ 'is-active': activeTab === 'session' }"
          :aria-selected="activeTab === 'session'"
          @click="activeTab = 'session'"
        >
          🏋️ Sessão Agora
          <template v-if="activeDraft"> · Em curso</template>
          <template v-else-if="queuedSessionsCount > 0"> ({{ queuedSessionsCount }} offline)</template>
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          :class="{ 'is-active': activeTab === 'progress' }"
          :aria-selected="activeTab === 'progress'"
          @click="openProgressTab"
        >
          📈 Evolução &amp; Cardio
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          :class="{ 'is-active': activeTab === 'macro' }"
          :aria-selected="activeTab === 'macro'"
          @click="activeTab = 'macro'"
        >
          🧭 Macro &amp; Mesociclos ({{ macrocycles.length }})
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          :class="{ 'is-active': activeTab === 'catalog' }"
          :aria-selected="activeTab === 'catalog'"
          @click="activeTab = 'catalog'"
        >
          📚 Catálogo ({{ exercises.length }})
        </button>
      </nav>

      <div v-if="loading && !microcycle" class="kitchen-loading">
        Preparando a arena do Campo de Treino...
      </div>

      <template v-else-if="activeTab === 'micro' && microcycle">
        <TrainingDayImpactBanner :impact="dayImpact" :busy="busy" @confirm-rest-day="markRestDayDone" />
        <MicrocycleWeekPanel
          :micro="microcycle"
          :exercises="exercises"
          :recovery-alert="lastRecoveryAlert"
          :busy="busy"
          @step-week="stepWeek"
          @add-session="addSession"
          @update-session="updateSession"
          @reschedule-session="rescheduleSession"
          @reserve-session="reserveSessionInRoutine"
          @delete-session="deleteSession"
          @start-session="handleStartPlanned"
        />
      </template>

      <ActiveWorkoutPanel
        v-else-if="activeTab === 'session'"
        :draft="activeDraft"
        :planned-sessions="microcycle?.sessions ?? []"
        :catalog="exercises"
        :suggestions="suggestions"
        :last-pain-guidance="lastPainGuidance"
        :rest-remaining-sec="restRemainingSec"
        :rest-total-sec="restTotalSec"
        :queued-count="queuedSessionsCount"
        :is-offline="isOffline"
        :busy="sessionBusy"
        @start-planned="handleStartPlanned"
        @start-freestyle="startFreestyleSession('Treino livre', exercises)"
        @add-exercise="addExerciseToDraft"
        @update-draft="updateDraft"
        @accept-progression="acceptProgression"
        @dismiss-progression="dismissProgression"
        @substitute-exercise="substituteExercise"
        @discard-draft="discardDraft"
        @finish-workout="finishWorkout"
        @start-rest="startRest"
        @add-rest="addRestSeconds"
        @skip-rest="skipRest"
        @report-pain="reportPain"
      />

      <TrainingProgressPanel
        v-else-if="activeTab === 'progress'"
        :analytics="analytics"
        :pain-logs="painLogs"
        :last-pain-guidance="lastPainGuidance"
        :fit3-available="fit3Available"
        :busy="sessionBusy"
        :read-fit3="readFit3CardioWindow"
        @log-cardio="logQuickCardio"
        @report-pain="reportPain"
        @delete-pain="deletePainLog"
      />

      <MacrocyclePanel
        v-else-if="activeTab === 'macro'"
        :macrocycles="macrocycles"
        :busy="busy"
        @create-macro="createMacrocycle"
        @delete-macro="deleteMacrocycle"
        @add-meso="addMesocycle"
        @update-week="updateMesocycleWeek"
        @delete-meso="deleteMesocycle"
      />

      <ExerciseCatalogPanel
        v-else-if="activeTab === 'catalog'"
        :exercises="exercises"
        :busy="busy"
        @seed-catalog="seedCatalog"
        @create-exercise="createExercise"
        @update-exercise="updateExercise"
        @delete-exercise="deleteExercise"
      />
    </component>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import '~/features/home/components/HeroHouse.css';
import '~/features/market/components/MarketView.css';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import { todayMondayKey } from '~/features/home/kitchen.types';
import { useTraining } from '../composables/useTraining';
import { useTrainingSession } from '../composables/useTrainingSession';
import type { MicrocycleSession } from '../training.types';
import ActiveWorkoutPanel from './ActiveWorkoutPanel.vue';
import ExerciseCatalogPanel from './ExerciseCatalogPanel.vue';
import MacrocyclePanel from './MacrocyclePanel.vue';
import MicrocycleWeekPanel from './MicrocycleWeekPanel.vue';
import PhoneTrainingHome, { type TrainingTool } from './PhoneTrainingHome.vue';
import PhoneWorkout from './PhoneWorkout.vue';
import TrainingDayImpactBanner from './TrainingDayImpactBanner.vue';
import TrainingProgressPanel from './TrainingProgressPanel.vue';
import './TrainingGround.css';

const { isPhone } = usePhoneLayout();

const activeTab = ref<'micro' | 'session' | 'progress' | 'macro' | 'catalog'>('micro');

const {
  weekStart,
  exercises,
  macrocycles,
  microcycle,
  dayImpact,
  lastRecoveryAlert,
  loading,
  busy,
  notice,
  error,
  loadAll,
  stepWeek,
  seedCatalog,
  createExercise,
  updateExercise,
  deleteExercise,
  createMacrocycle,
  deleteMacrocycle,
  addMesocycle,
  updateMesocycleWeek,
  deleteMesocycle,
  addSession,
  updateSession,
  rescheduleSession,
  reserveSessionInRoutine,
  deleteSession,
  markRestDayDone,
} = useTraining();

const {
  activeDraft,
  suggestions,
  analytics,
  painLogs,
  lastPainGuidance,
  restTotalSec,
  restRemainingSec,
  queuedSessionsCount,
  fit3Available,
  offline: isOffline,
  busy: sessionBusy,
  notice: sessionNotice,
  error: sessionError,
  loadProgressData,
  refreshProgression,
  startFromPlannedSession,
  startFreestyleSession,
  addExerciseToDraft,
  updateDraft,
  acceptProgression,
  dismissProgression,
  substituteExercise,
  discardDraft,
  finishWorkout,
  startRest,
  addRestSeconds,
  skipRest,
  logQuickCardio,
  readFit3CardioWindow,
  reportPain,
  deletePainLog,
} = useTrainingSession(() => loadAll(weekStart.value));

const activeNotice = computed(() => sessionNotice.value ?? notice.value);
const activeError = computed(() => sessionError.value ?? error.value);

async function handleStartPlanned(session: MicrocycleSession) {
  const ready = startFromPlannedSession(session, weekStart.value);
  // no celular o treino abre na hora; a última marca chega em seguida, se houver internet
  tool.value = null;
  working.value = true;
  await ready;
  activeTab.value = 'session';
}

/* ---------- celular ---------- */
/** a página do treino aberta por cima da tela principal */
const working = ref(false);
const tool = ref<TrainingTool | null>(null);

const TOOLS = {
  micro: { tab: 'micro', title: 'Semana', sub: 'Os treinos de cada dia' },
  progress: { tab: 'progress', title: 'Evolução', sub: 'Volume e recordes' },
  cardio: { tab: 'progress', title: 'Cardio', sub: 'Corrida, caminhada e Fit3' },
  macro: { tab: 'macro', title: 'Ciclo', sub: 'As semanas de treino' },
  catalog: { tab: 'catalog', title: 'Exercícios', sub: 'O seu catálogo' },
  pain: { tab: 'progress', title: 'Dor', sub: 'Registro de desconforto' },
} as const;

const frame = computed(() => {
  if (!isPhone.value || !tool.value) return { class: 'hero-house-page training-page' };
  const { title, sub } = TOOLS[tool.value];
  return {
    title,
    sub,
    art: 'training-arms',
    backLabel: 'Voltar ao Campo de Treino',
    class: 'training-tool',
    onClose: closeTool,
  };
});

async function openTool(next: TrainingTool) {
  clearNotes();
  tool.value = next;
  activeTab.value = TOOLS[next].tab;
  await nextTick();
  // cardio e dor ainda dividem o painel da Evolução: a página já abre na parte certa
  document.querySelector(`.training-tool [data-section='${next}']`)?.scrollIntoView();
}

function closeTool() {
  tool.value = null;
  // a tela principal é sempre a da semana de agora
  if (weekStart.value !== todayMondayKey()) void loadAll(todayMondayKey());
}

function clearNotes() {
  notice.value = null;
  error.value = null;
  sessionNotice.value = null;
  sessionError.value = null;
}

/** o aviso do que deu certo sai sozinho; o erro fica até a pessoa fechar */
let noteTimer: ReturnType<typeof setTimeout> | undefined;
watch([isPhone, activeNotice], ([phone, text]) => {
  clearTimeout(noteTimer);
  if (!phone || !text) return;
  noteTimer = setTimeout(() => {
    notice.value = null;
    sessionNotice.value = null;
  }, 7000);
});
onBeforeUnmount(() => clearTimeout(noteTimer));

function handleStartFree() {
  clearNotes();
  startFreestyleSession();
  working.value = true;
}

function closeWorkout() {
  clearNotes();
  working.value = false;
}

async function finishOnPhone() {
  if (await finishWorkout()) working.value = false;
}

function discardOnPhone() {
  working.value = false;
  discardDraft();
}

function openProgressTab() {
  activeTab.value = 'progress';
  void loadProgressData(weekStart.value);
}

onMounted(() => {
  void loadAll();
  void refreshProgression();
  void loadProgressData(weekStart.value);
});
</script>
