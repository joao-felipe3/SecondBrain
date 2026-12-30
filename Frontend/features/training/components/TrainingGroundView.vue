<template>
  <main class="hero-house-page training-page">
    <header class="hero-house-header">
      <div class="hero-house-title-wrap">
        <NuxtLink to="/city" class="kitchen-back-link">← Athenodora</NuxtLink>
        <h1>⚔️ Campo de Treino</h1>
        <p class="hero-house-subtitle">
          Organize macro, meso e microciclos com semana leve, encaixe sessões na Rotina Invisível e
          remarque respeitando seu descanso — sem punição nem culpa.
        </p>
      </div>

      <div class="hero-house-wings">
        <NuxtLink to="/home" class="wing-pill is-open" style="text-decoration: none">
          🍳 Cozinha →
        </NuxtLink>
      </div>
    </header>

    <div v-if="notice" class="kitchen-banner is-notice" role="status">{{ notice }}</div>
    <div v-if="error" class="kitchen-banner is-error" role="alert">{{ error }}</div>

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
        🏋️ Catálogo de Exercícios ({{ exercises.length }})
      </button>
    </nav>

    <div v-if="loading && !microcycle" class="kitchen-loading">
      Preparando a arena do Campo de Treino...
    </div>

    <MicrocycleWeekPanel
      v-else-if="activeTab === 'micro' && microcycle"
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
import { onMounted, ref } from 'vue';
import '~/features/home/components/HeroHouse.css';
import '~/features/market/components/MarketView.css';
import { useTraining } from '../composables/useTraining';
import ExerciseCatalogPanel from './ExerciseCatalogPanel.vue';
import MacrocyclePanel from './MacrocyclePanel.vue';
import MicrocycleWeekPanel from './MicrocycleWeekPanel.vue';
import './TrainingGround.css';

const activeTab = ref<'micro' | 'macro' | 'catalog'>('micro');

const {
  exercises,
  macrocycles,
  microcycle,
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
} = useTraining();

onMounted(() => {
  void loadAll();
});
</script>
