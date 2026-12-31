<template>
  <main class="hero-house-page" :class="{ 'is-room': isRoom }">
    <!-- No computador é a Cozinha pintada: o conteúdo vai no quadro e os objetos da sala trocam de aba -->
    <div class="kitchen-stage">
      <img v-if="isRoom" class="kitchen-bg" :src="ROOM_URL" alt="" decoding="async" draggable="false" />
      <header class="hero-house-header">
        <div class="hero-house-title-wrap">
          <NuxtLink to="/city" class="kitchen-back-link">← Athenodora</NuxtLink>
          <h1>🏠 Casa do Herói · Cozinha</h1>
          <p class="hero-house-subtitle">
            Planeje a semana sobre a sua Rotina Invisível, registre o que comeu em 1 toque e acompanhe
            suas faixas sem pressão nem culpa.
          </p>
        </div>

        <div class="hero-house-wings" aria-label="Alas da Casa do Herói">
          <NuxtLink to="/market" class="wing-pill is-open is-market" style="text-decoration: none">
            <span class="kitchen-tag">🛒 Mercado &amp; Dia de Cozinhar →</span>
          </NuxtLink>
          <span class="wing-pill is-open is-here">🍳 Cozinha · Aberta</span>
          <NuxtLink
            v-if="!roomPaused"
            to="/home/room"
            class="wing-pill is-open is-door"
            style="text-decoration: none"
            data-room-wing="true"
          >
            🔐 Quarto &amp; Diário →
            <template v-if="hasRoomReminder"> · 🔔</template>
          </NuxtLink>
        </div>
      </header>

      <nav class="kitchen-tabs" role="tablist" aria-label="Seções da Cozinha">
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          data-tab="plan"
          :class="{ 'is-active': activeTab === 'plan' }"
          :aria-selected="activeTab === 'plan'"
          @click="activeTab = 'plan'"
        >
          <span class="kitchen-tag">📅 Cardápio da Semana</span>
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          data-tab="recipes"
          :class="{ 'is-active': activeTab === 'recipes' }"
          :aria-selected="activeTab === 'recipes'"
          @click="activeTab = 'recipes'"
        >
          <span class="kitchen-tag">📖 Receitas ({{ recipes.length }})</span>
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          data-tab="profile"
          :class="{ 'is-active': activeTab === 'profile' }"
          :aria-selected="activeTab === 'profile'"
          @click="activeTab = 'profile'"
        >
          <span class="kitchen-tag">⚙️ Perfil &amp; Privacidade</span>
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          data-tab="intake"
          :class="{ 'is-active': activeTab === 'intake' }"
          :aria-selected="activeTab === 'intake'"
          @click="openIntakeTab"
        >
          <span class="kitchen-tag">🍽️ Registro &amp; Nutrição</span>
        </button>
        <button
          type="button"
          role="tab"
          class="kitchen-tab"
          data-tab="review"
          :class="{ 'is-active': activeTab === 'review' }"
          :aria-selected="activeTab === 'review'"
          @click="openReviewTab"
        >
          <span class="kitchen-tag">🧭 Revisão &amp; Ciclo</span>
        </button>
      </nav>

      <div
        ref="board"
        class="kitchen-board"
        :style="{ '--page': page }"
        @focusin="follow"
        @wheel="isRoom && roll($event)"
      >
        <div class="kitchen-board-sheet">
          <div v-if="activeNotice" class="kitchen-banner is-notice" role="status">
            {{ activeNotice }}
          </div>
          <div v-if="activeError" class="kitchen-banner is-error" role="alert">{{ activeError }}</div>

          <div v-if="loading && !weekPlan" class="kitchen-loading">
            Preparando a bancada da Cozinha...
          </div>

          <WeeklyMealPlanPanel
            v-else-if="activeTab === 'plan' && weekPlan"
            :plan="weekPlan"
            :recipes="recipes"
            :templates="templates"
            :busy="busy || intakeBusy"
            :compact="isRoom"
            @step-week="stepWeek"
            @sync-routine="syncWithRoutine"
            @repeat-prev="repeatPreviousWeek"
            @apply-template="applyTemplate"
            @save-template="saveCurrentAsTemplate"
            @delete-template="deleteTemplate"
            @update-slot="updateSlot"
            @toggle-plan-b="togglePlanB"
            @log-slot="(slotId) => logFromPlannedSlot(slotId, weekPlan!.weekStart, 1)"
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

          <NutritionIntakePanel
            v-else-if="activeTab === 'intake'"
            :selected-date="selectedDate"
            :week-start="weekPlan?.weekStart ?? ''"
            :today-slots="slotsForSelectedDate"
            :day-logs="dayLogs"
            :summary="dailySummary"
            :weekly-micros="weeklyMicros"
            :foods="foodResults"
            :food-attribution="foodAttribution"
            :barcode-result="barcodeResult"
            :parsed-draft="parsedDraft"
            :numberless-mode="profile?.numberlessMode === true"
            :busy="intakeBusy"
            @step-date="stepDate"
            @log-slot="logFromPlannedSlot"
            @adjust-portion="adjustLogPortion"
            @delete-log="deleteMealLog"
            @search-foods="searchFoods"
            @lookup-barcode="lookupBarcode"
            @save-custom-food="saveCustomFood"
            @parse-text="parseFreeText"
            @confirm-meal="confirmMealLog"
            @clear-draft="clearParsedDraft"
          />

          <HealthReviewPanel
            v-else-if="activeTab === 'review'"
            :week-start="weekPlan?.weekStart ?? todayMondayKey()"
            :cycle-sync="cycleSync"
            :day-impact="dayImpact"
            :reviews="weeklyReviews"
            :measurements="measurements"
            :numberless-mode="profile?.numberlessMode === true"
            :busy="reviewBusy"
            @save-review="saveWeeklyReview"
            @add-measurement="addMeasurement"
            @delete-measurement="deleteMeasurement"
            @confirm-rest-day="markRestDayDone"
          />
        </div>
        <div
          v-if="isRoom && count > 1"
          class="kitchen-pager"
          role="group"
          aria-label="Páginas do quadro"
        >
          <button type="button" aria-label="Página anterior" :disabled="!page" @click="turn(-1)">
            ←
          </button>
          <span role="status">Página {{ page + 1 }} de {{ count }}</span>
          <button
            type="button"
            aria-label="Próxima página"
            :disabled="page === count - 1"
            @click="turn(1)"
          >
            →
          </button>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useColumnPages } from '~/composables/ui/useColumnPages';
import { useApiFetch } from '~/composables/useApiFetch';
import '~/features/training/components/TrainingGround.css';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useHealthReview } from '../composables/useHealthReview';
import { useKitchen } from '../composables/useKitchen';
import { useNutritionIntake } from '../composables/useNutritionIntake';
import { todayMondayKey } from '../kitchen.types';
import HealthProfilePanel from './HealthProfilePanel.vue';
import HealthReviewPanel from './HealthReviewPanel.vue';
import KitchenRecipesPanel from './KitchenRecipesPanel.vue';
import NutritionIntakePanel from './NutritionIntakePanel.vue';
import WeeklyMealPlanPanel from './WeeklyMealPlanPanel.vue';
import './HeroHouse.css';
import './KitchenRoom.css';

const ROOM_URL = '/imagens/Cozinha-expandido.webp';
const { isPhone } = usePhoneLayout();
const isRoom = computed(() => isPhone.value === false);
const board = ref<HTMLElement | null>(null);
const { page, count, turn, follow, roll } = useColumnPages(board);

const activeTab = ref<'plan' | 'recipes' | 'profile' | 'intake' | 'review'>('plan');
const { get: apiGet } = useApiFetch();
const roomPaused = ref(false);
const hasRoomReminder = ref(false);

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

const {
  selectedDate,
  dayLogs,
  dailySummary,
  weeklyMicros,
  foodResults,
  foodAttribution,
  barcodeResult,
  parsedDraft,
  busy: intakeBusy,
  notice: intakeNotice,
  error: intakeError,
  loadDayData,
  stepDate,
  searchFoods,
  lookupBarcode,
  saveCustomFood,
  parseFreeText,
  confirmMealLog,
  logFromPlannedSlot,
  adjustLogPortion,
  deleteMealLog,
  clearParsedDraft,
} = useNutritionIntake(() => loadAll());

const {
  cycleSync,
  dayImpact,
  weeklyReviews,
  measurements,
  busy: reviewBusy,
  notice: reviewNotice,
  error: reviewError,
  loadReviewHub,
  saveWeeklyReview,
  addMeasurement,
  deleteMeasurement,
  markRestDayDone,
} = useHealthReview();

const activeNotice = computed(() => reviewNotice.value ?? intakeNotice.value ?? notice.value);
const activeError = computed(() => reviewError.value ?? intakeError.value ?? error.value);

const slotsForSelectedDate = computed(
  () => weekPlan.value?.slots.filter((s) => s.date === selectedDate.value) ?? [],
);

// outra aba começa na primeira página
watch(activeTab, () => turn(-page.value));

function openIntakeTab() {
  activeTab.value = 'intake';
  void loadDayData(selectedDate.value);
  if (foodResults.value.length === 0) void searchFoods('');
}

function openReviewTab() {
  activeTab.value = 'review';
  void loadReviewHub(weekPlan.value?.weekStart ?? todayMondayKey());
}

onMounted(() => {
  void loadAll();
  void apiGet<{ paused?: boolean; dueDiscreteReminderCount?: number }>('/relationships/vault/status')
    .then((s) => {
      if (!s) return;
      roomPaused.value = s.paused === true;
      hasRoomReminder.value = !s.paused && (s.dueDiscreteReminderCount ?? 0) > 0;
    })
    .catch(() => undefined);
});
</script>
