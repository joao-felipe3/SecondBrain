<template>
  <main class="hero-house-page training-page">
    <header class="hero-house-header">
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

    <nav class="kitchen-tabs" role="tablist" aria-label="Seções do Campo de Treino">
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
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import '~/features/home/components/HeroHouse.css';
import '~/features/market/components/MarketView.css';
import { useTraining } from '../composables/useTraining';
import { useTrainingSession } from '../composables/useTrainingSession';
import type { MicrocycleSession } from '../training.types';
import ActiveWorkoutPanel from './ActiveWorkoutPanel.vue';
import ExerciseCatalogPanel from './ExerciseCatalogPanel.vue';
import MacrocyclePanel from './MacrocyclePanel.vue';
import MicrocycleWeekPanel from './MicrocycleWeekPanel.vue';
import TrainingDayImpactBanner from './TrainingDayImpactBanner.vue';
import TrainingProgressPanel from './TrainingProgressPanel.vue';
import './TrainingGround.css';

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
  await startFromPlannedSession(session, weekStart.value);
  activeTab.value = 'session';
}

function openProgressTab() {
  activeTab.value = 'progress';
  void loadProgressData(weekStart.value);
}

onMounted(() => {
  void loadAll();
  void loadProgressData(weekStart.value);
});
</script>
