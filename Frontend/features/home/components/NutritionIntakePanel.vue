<template>
  <section class="kitchen-panel" aria-label="Registro alimentar e nutrição">
    <div class="kitchen-toolbar">
      <div class="week-nav">
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          @click="emit('step-date', -1)"
        >
          ← Dia anterior
        </button>
        <div class="week-nav-label">
          <strong>{{ formatShortDate(selectedDate) }} ({{ selectedDate }})</strong>
          <span v-if="summary">
            {{
              summary.status === 'no_data'
                ? '⚪ Sem dado registrado'
                : `✅ ${summary.loggedMealsCount} refeições registradas`
            }}
            <template v-if="summary.dayMode === 'training'"> · 🏋️ Faixa dia de treino</template>
            <template v-else-if="summary.dayMode === 'rest'"> · 🌿 Faixa dia de descanso</template>
          </span>
        </div>
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          @click="emit('step-date', 1)"
        >
          Próximo dia →
        </button>
      </div>
    </div>

    <div v-if="numberlessMode" class="expiring-recipes-box" role="status" data-numberless-active="true">
      <h3>🌿 Modo sem números ativo</h3>
      <p>
        Calorias, gramas e faixas numéricas estão ocultas. Você pode registrar em 1 toque o que comeu e
        acompanhar a regularidade das refeições sem pressão.
      </p>
    </div>

    <!-- Planejado vs. Comido contra faixas (Itens 17 e 19) -->
    <div v-else-if="summary" class="progress-section-card">
      <div class="kitchen-toolbar">
        <div>
          <h3>📊 Planejado vs. Comido (contra suas faixas)</h3>
          <p class="kitchen-muted">
            <template v-if="summary.status === 'no_data'">
              Dia sem registro aparece como <strong>sem dado</strong> — nunca como zero nem como falha.
            </template>
            <template v-else>
              Metas em faixas
              <template v-if="summary.effectiveFrom">
                desde {{ formatShortDate(summary.effectiveFrom) }}</template
              >
              <template v-if="summary.prescribedBy"> · {{ summary.prescribedBy }}</template
              >.
            </template>
          </p>
        </div>
        <span
          class="wing-pill"
          :class="summary.status === 'logged' ? 'is-open' : 'is-soon'"
          data-day-status="true"
        >
          {{ summary.statusLabel }}
        </span>
      </div>

      <div class="macro-compare-table">
        <div class="macro-compare-head">
          <span>Nutriente</span>
          <span>Planejado</span>
          <span>Comido</span>
          <span>Faixa</span>
          <span>Situação</span>
        </div>
        <div v-for="row in macroRows" :key="row.key" class="macro-compare-row">
          <strong>{{ row.label }}</strong>
          <span>{{ row.item.planned }} {{ row.unit }}</span>
          <span :data-eaten-metric="row.key">
            {{ row.item.eaten === null ? 'Sem dado' : `${row.item.eaten} ${row.unit}` }}
          </span>
          <span class="kitchen-muted">{{
            formatRange(row.item.target.min, row.item.target.max, row.unit)
          }}</span>
          <span class="macro-status-pill" :class="`is-${row.item.status}`">
            {{ RANGE_STATUS_LABELS[row.item.status] }}
          </span>
        </div>
      </div>
    </div>

    <!-- Registro em 1 toque do planejado (Item 13) -->
    <div v-if="todaySlots.length > 0" class="progress-section-card">
      <h3>⚡ Registro em 1 toque do planejado</h3>
      <div class="taco-results-list">
        <div v-for="s in todaySlots" :key="s.id" class="taco-food-row">
          <div>
            <strong>{{ s.label }}</strong>
            <span class="kitchen-muted">
              ·
              {{
                s.activeChoice === 'planB'
                  ? s.planBTitle || s.mealTitle
                  : s.mealTitle || 'Sem prato definido'
              }}
            </span>
          </div>
          <div class="slot-quick-actions">
            <button
              type="button"
              class="kitchen-btn is-primary is-xs"
              :disabled="busy"
              :data-log-slot="s.id"
              @click="emit('log-slot', s.id, weekStart, 1)"
            >
              ✅ Comi (1×)
            </button>
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('log-slot', s.id, weekStart, 0.5)"
            >
              0.5×
            </button>
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('log-slot', s.id, weekStart, 1.5)"
            >
              1.5×
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Registros do dia com ajuste rápido de porção -->
    <div class="progress-section-card">
      <h3>🍽️ Refeições registradas em {{ formatShortDate(selectedDate) }}</h3>
      <ul v-if="dayLogs.length > 0" class="evolution-list">
        <li v-for="log in dayLogs" :key="log.id" class="evolution-row">
          <div>
            <strong>{{ log.title }}</strong>
            <span class="kitchen-muted">
              · porção {{ log.portionMultiplier }}×
              <template v-if="!numberlessMode">
                · {{ log.totals.kcal }} kcal (P {{ log.totals.proteinG }}g · C {{ log.totals.carbsG }}g ·
                G {{ log.totals.fatG }}g · F {{ log.totals.fiberG }}g)
              </template>
            </span>
          </div>
          <div class="slot-quick-actions">
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              :data-portion-up="log.id"
              @click="emit('adjust-portion', log.id, log.portionMultiplier === 1 ? 1.5 : 1)"
            >
              {{ log.portionMultiplier === 1 ? '1.5×' : '1×' }}
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              aria-label="Remover registro alimentar"
              :disabled="busy"
              @click="emit('delete-log', log.id)"
            >
              🗑️
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="kitchen-muted" data-no-logs-state="true">
        Sem dado registrado para este dia ainda (nunca conta como zero nem falha).
      </p>
    </div>

    <FoodEntryComposer
      :foods="foods"
      :food-attribution="foodAttribution"
      :barcode-result="barcodeResult"
      :parsed-draft="parsedDraft"
      :numberless-mode="numberlessMode"
      :busy="busy"
      @search-foods="emit('search-foods', $event)"
      @lookup-barcode="emit('lookup-barcode', $event)"
      @save-custom-food="emit('save-custom-food', $event)"
      @parse-text="emit('parse-text', $event)"
      @confirm-meal="(t, items) => emit('confirm-meal', t, items)"
      @clear-draft="emit('clear-draft')"
    />

    <!-- Micronutrientes pela média semanal (Itens 18 e 19) -->
    <div v-if="weeklyMicros && !numberlessMode" class="progress-section-card" data-weekly-micros="true">
      <div class="kitchen-toolbar">
        <div>
          <h3>
            🧬 Micronutrientes — média semanal ({{ weeklyMicros.loggedDaysCount }}/7 dias registrados)
          </h3>
          <p class="kitchen-muted">{{ weeklyMicros.reliabilityNote }}</p>
        </div>
        <span class="wing-pill is-open">Dado confiável: {{ weeklyMicros.reliableDataPercent }}%</span>
      </div>

      <div class="slot-context-row">
        <span
          v-for="d in weeklyMicros.days"
          :key="d.date"
          class="context-chip"
          :class="{ 'is-logged-day': d.status === 'logged' }"
        >
          {{ formatShortDate(d.date) }}:
          {{ d.status === 'logged' ? `${d.mealsCount} reg.` : 'sem dado' }}
        </span>
      </div>

      <div class="training-kpi-grid">
        <div v-for="avg in weeklyMicros.averages" :key="avg.key" class="training-kpi-card">
          <span class="kitchen-muted">{{ avg.label }}</span>
          <strong>
            {{ avg.dailyAverage === null ? 'Sem dado' : `${avg.dailyAverage} ${avg.unit}/dia` }}
          </strong>
        </div>
      </div>

      <p class="pain-disclaimer">{{ weeklyMicros.disclaimer }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  formatShortDate,
  RANGE_STATUS_LABELS,
  type BarcodeLookupResult,
  type DailyNutritionSummary,
  type FoodReferenceItem,
  type LoggedFoodItem,
  type MealLogItem,
  type MealPlanSlot,
  type ParsedMealDraftResult,
  type WeeklyMicronutrientsSummary,
} from '../kitchen.types';
import FoodEntryComposer from './FoodEntryComposer.vue';

const props = defineProps<{
  selectedDate: string;
  weekStart: string;
  todaySlots: MealPlanSlot[];
  dayLogs: MealLogItem[];
  summary: DailyNutritionSummary | null;
  weeklyMicros: WeeklyMicronutrientsSummary | null;
  foods: FoodReferenceItem[];
  foodAttribution: string;
  barcodeResult: BarcodeLookupResult | null;
  parsedDraft: ParsedMealDraftResult | null;
  numberlessMode: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  'step-date': [delta: number];
  'log-slot': [slotId: string, weekStart: string, portionMultiplier: number];
  'adjust-portion': [id: string, portionMultiplier: number];
  'delete-log': [id: string];
  'search-foods': [query: string];
  'lookup-barcode': [barcode: string];
  'save-custom-food': [payload: Record<string, unknown>];
  'parse-text': [text: string];
  'confirm-meal': [title: string, items: LoggedFoodItem[]];
  'clear-draft': [];
}>();

const macroRows = computed(() => {
  const c = props.summary?.comparison;
  if (!c) return [];
  return [
    { key: 'kcal', label: 'Calorias', unit: 'kcal', item: c.kcal },
    { key: 'proteinG', label: 'Proteínas', unit: 'g', item: c.proteinG },
    { key: 'carbsG', label: 'Carboidratos', unit: 'g', item: c.carbsG },
    { key: 'fatG', label: 'Gorduras', unit: 'g', item: c.fatG },
    { key: 'fiberG', label: 'Fibras', unit: 'g', item: c.fiberG },
  ];
});

function formatRange(min: number | null, max: number | null, unit: string): string {
  if (min === null && max === null) return '—';
  if (min !== null && max !== null) return `${min}–${max} ${unit}`;
  if (min !== null) return `≥ ${min} ${unit}`;
  return `≤ ${max} ${unit}`;
}
</script>
