<template>
  <main class="hero-house-page">
    <header class="hero-house-header">
      <div class="hero-house-title-wrap">
        <NuxtLink to="/city" class="kitchen-back-link">← Athenodora</NuxtLink>
        <h1>🏠 Casa do Herói · Cozinha</h1>
        <p class="hero-house-subtitle">
          Planeje a semana sobre a sua Rotina Invisível, deixe o Plano B a 1 toque e cozinhe sem pressão
          nem culpa.
        </p>
      </div>

      <div class="hero-house-wings" aria-label="Alas da Casa do Herói">
        <NuxtLink to="/market" class="wing-pill is-open" style="text-decoration: none">
          🛒 Mercado &amp; Dia de Cozinhar →
        </NuxtLink>
        <span class="wing-pill is-open">🍳 Cozinha · Aberta</span>
        <span class="wing-pill is-soon">🔐 Quarto &amp; Diário · Em breve</span>
      </div>
    </header>

    <div v-if="notice" class="kitchen-banner is-notice" role="status">{{ notice }}</div>
    <div v-if="error" class="kitchen-banner is-error" role="alert">{{ error }}</div>

    <nav class="kitchen-tabs" role="tablist" aria-label="Seções da Cozinha">
      <button
        type="button"
        role="tab"
        class="kitchen-tab"
        :class="{ 'is-active': activeTab === 'plan' }"
        :aria-selected="activeTab === 'plan'"
        @click="activeTab = 'plan'"
      >
        📅 Cardápio da Semana
      </button>
      <button
        type="button"
        role="tab"
        class="kitchen-tab"
        :class="{ 'is-active': activeTab === 'recipes' }"
        :aria-selected="activeTab === 'recipes'"
        @click="activeTab = 'recipes'"
      >
        📖 Receitas ({{ recipes.length }})
      </button>
      <button
        type="button"
        role="tab"
        class="kitchen-tab"
        :class="{ 'is-active': activeTab === 'profile' }"
        :aria-selected="activeTab === 'profile'"
        @click="activeTab = 'profile'"
      >
        ⚙️ Perfil &amp; Privacidade
      </button>
    </nav>

    <div v-if="loading && !weekPlan" class="kitchen-loading">Preparando a bancada da Cozinha...</div>

    <WeeklyMealPlanPanel
      v-else-if="activeTab === 'plan' && weekPlan"
      :plan="weekPlan"
      :recipes="recipes"
      :templates="templates"
      :busy="busy"
      @step-week="stepWeek"
      @sync-routine="syncWithRoutine"
      @repeat-prev="repeatPreviousWeek"
      @apply-template="applyTemplate"
      @save-template="saveCurrentAsTemplate"
      @delete-template="deleteTemplate"
      @update-slot="updateSlot"
      @toggle-plan-b="togglePlanB"
    />

    <KitchenRecipesPanel
      v-else-if="activeTab === 'recipes'"
      :recipes="recipes"
      :numberless-mode="profile?.numberlessMode === true"
      :busy="busy"
      @create-recipe="createRecipe"
      @update-recipe="updateRecipe"
      @delete-recipe="deleteRecipe"
    />

    <HealthProfilePanel
      v-else-if="activeTab === 'profile' && profile"
      :profile="profile"
      :busy="busy"
      @save-profile="saveProfile"
      @export-data="exportHealthData"
      @delete-all-data="deleteAllHealthData"
    />
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useKitchen } from '../composables/useKitchen';
import HealthProfilePanel from './HealthProfilePanel.vue';
import KitchenRecipesPanel from './KitchenRecipesPanel.vue';
import WeeklyMealPlanPanel from './WeeklyMealPlanPanel.vue';
import './HeroHouse.css';

const activeTab = ref<'plan' | 'recipes' | 'profile'>('plan');

const {
  profile,
  recipes,
  weekPlan,
  templates,
  loading,
  busy,
  notice,
  error,
  loadAll,
  stepWeek,
  syncWithRoutine,
  updateSlot,
  togglePlanB,
  repeatPreviousWeek,
  applyTemplate,
  saveCurrentAsTemplate,
  deleteTemplate,
  saveProfile,
  createRecipe,
  updateRecipe,
  deleteRecipe,
  exportHealthData,
  deleteAllHealthData,
} = useKitchen();

onMounted(() => {
  void loadAll();
});
</script>
