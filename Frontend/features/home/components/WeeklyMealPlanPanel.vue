<template>
  <section
    class="kitchen-panel week-panel"
    :class="{ 'is-compact': compact, 'has-tools': showTools }"
    aria-label="Cardápio da semana"
  >
    <div class="kitchen-toolbar">
      <div class="week-nav">
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          aria-label="Semana anterior"
          @click="emit('step-week', -1)"
        >
          {{ compact ? '←' : '← Anterior' }}
        </button>
        <div class="week-nav-label">
          <strong>
            Semana de {{ formatShortDate(plan.weekStart) }} a {{ formatShortDate(plan.weekEnd) }}
          </strong>
          <span>
            {{ plannedCount }}/{{ plan.slots.length }} planejadas · {{ planBReadyCount }} com Plano B
          </span>
        </div>
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          aria-label="Próxima semana"
          @click="emit('step-week', 1)"
        >
          {{ compact ? '→' : 'Próxima →' }}
        </button>
        <button
          v-if="compact"
          type="button"
          class="kitchen-btn is-ghost week-more"
          :aria-expanded="showTools"
          @click="showTools = !showTools"
        >
          {{ showTools ? 'Fechar opções' : 'Opções' }}
        </button>
      </div>

      <div class="kitchen-actions">
        <button
          type="button"
          class="kitchen-btn is-secondary"
          :disabled="busy"
          data-action="sync-routine"
          @click="emit('sync-routine')"
        >
          🔄 Sincronizar Rotina
        </button>
        <button
          type="button"
          class="kitchen-btn is-secondary"
          :disabled="busy"
          data-action="repeat-prev"
          @click="emit('repeat-prev')"
        >
          📋 Repetir semana anterior
        </button>
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          @click="showTemplateBox = !showTemplateBox"
        >
          ⭐ Cardápios salvos ({{ templates.length }})
        </button>
      </div>
    </div>

    <div v-if="showTemplateBox" class="template-drawer">
      <form class="template-save-form" @submit.prevent="handleSaveTemplate">
        <input
          v-model="newTemplateName"
          type="text"
          class="kitchen-input"
          placeholder="Ex.: Semana corrida no escritório"
          maxlength="100"
          aria-label="Nome do cardápio salvo"
        />
        <button type="submit" class="kitchen-btn is-primary" :disabled="busy || !newTemplateName.trim()">
          Salvar esta semana
        </button>
      </form>

      <ul v-if="templates.length > 0" class="template-list">
        <li v-for="tpl in templates" :key="tpl.id" class="template-item">
          <div>
            <strong>{{ tpl.templateName }}</strong>
            <span>{{ tpl.plannedMealsCount }} refeições · {{ tpl.planBCount }} Planos B</span>
          </div>
          <div class="template-item-actions">
            <button
              type="button"
              class="kitchen-btn is-secondary is-sm"
              :disabled="busy"
              @click="emit('apply-template', tpl.id)"
            >
              Aplicar
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-sm"
              :disabled="busy"
              aria-label="Excluir cardápio salvo"
              @click="emit('delete-template', tpl.id)"
            >
              🗑️
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="kitchen-muted">
        Nenhum cardápio salvo ainda. Monte uma semana que funcione bem e salve para repetir com 1 clique.
      </p>
    </div>

    <div class="day-switcher-row">
      <div class="day-pills" role="tablist" aria-label="Dias da semana">
        <button
          v-for="day in days"
          :key="day.date"
          type="button"
          role="tab"
          class="day-pill"
          :class="{ 'is-active': viewMode === 'day' && activeDate === day.date }"
          :aria-selected="viewMode === 'day' && activeDate === day.date"
          @click="selectDay(day.date)"
        >
          <span>{{ WEEKDAY_NAMES[day.dayOfWeek] }}</span>
          <small>{{ formatShortDate(day.date) }}</small>
        </button>
      </div>

      <button
        type="button"
        class="kitchen-btn is-ghost is-sm"
        @click="viewMode = viewMode === 'day' ? 'week' : 'day'"
      >
        {{ viewMode === 'day' ? 'Ver semana inteira' : 'Focar 1 dia' }}
      </button>
    </div>

    <div v-if="mealTabs.length > 0" class="meal-tabs" role="tablist" aria-label="Refeições do dia">
      <button
        v-for="item in mealTabs"
        :key="item.id"
        type="button"
        role="tab"
        class="filter-pill"
        :class="{ 'is-active': item.id === activeMealId }"
        :aria-selected="item.id === activeMealId"
        @click="chosenKey = item.slotKey"
      >
        {{ item.label }}{{ item.mealTitle || item.recipeId ? ' ✓' : '' }}
      </button>
    </div>

    <div class="meal-days-grid" :class="{ 'is-single-day': viewMode === 'day' }">
      <article v-for="day in visibleDays" :key="day.date" class="meal-day-card" :data-day="day.date">
        <header class="meal-day-head">
          <h3>{{ WEEKDAY_NAMES[day.dayOfWeek] }} · {{ formatShortDate(day.date) }}</h3>
          <span class="day-progress-pill">
            {{ day.slots.filter((s) => Boolean(s.mealTitle || s.planBTitle)).length }}/{{
              day.slots.length
            }}
          </span>
        </header>

        <div class="meal-slot-list">
          <MealSlotCard
            v-for="item in shownSlots(day.slots)"
            :key="item.id"
            :meal-slot="item"
            :recipes="recipes"
            :plan-b-recipes="planBRecipes"
            :busy="busy"
            @update-slot="(id, payload) => emit('update-slot', id, payload)"
            @toggle-plan-b="(id) => emit('toggle-plan-b', id)"
            @log-slot="(id) => emit('log-slot', id)"
          />
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  formatShortDate,
  todayDateKeyLocal,
  WEEKDAY_NAMES,
  type MealPlanSlot,
  type MealPlanTemplateSummary,
  type NutritionRecipe,
  type WeeklyMealPlan,
} from '../kitchen.types';
import MealSlotCard from './MealSlotCard.vue';

const props = defineProps<{
  plan: WeeklyMealPlan;
  recipes: NutritionRecipe[];
  templates: MealPlanTemplateSummary[];
  busy: boolean;
  /** no quadro da Cozinha pintada: topo numa linha e uma refeição por vez */
  compact?: boolean;
}>();

const emit = defineEmits<{
  'step-week': [delta: number];
  'sync-routine': [];
  'repeat-prev': [];
  'apply-template': [templateId: string];
  'save-template': [name: string];
  'delete-template': [templateId: string];
  'update-slot': [slotId: string, payload: Record<string, unknown>];
  'toggle-plan-b': [slotId: string];
  'log-slot': [slotId: string];
}>();

const viewMode = ref<'day' | 'week'>('day');
const showTemplateBox = ref(false);
const newTemplateName = ref('');
const activeDate = ref<string>('');
const showTools = ref(false);
/** a refeição escolhida vale para os outros dias também */
const chosenKey = ref('');

const days = computed(() => {
  const map = new Map<string, { date: string; dayOfWeek: number; slots: MealPlanSlot[] }>();
  for (const slot of props.plan.slots) {
    let entry = map.get(slot.date);
    if (!entry) {
      entry = { date: slot.date, dayOfWeek: slot.dayOfWeek, slots: [] };
      map.set(slot.date, entry);
    }
    entry.slots.push(slot);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
});

watch(
  () => props.plan.weekStart,
  () => {
    const today = todayDateKeyLocal();
    const hasToday = days.value.some((d) => d.date === today);
    activeDate.value = hasToday ? today : (days.value[0]?.date ?? '');
  },
  { immediate: true },
);

const visibleDays = computed(() =>
  viewMode.value === 'week' ? days.value : days.value.filter((d) => d.date === activeDate.value),
);

const plannedCount = computed(
  () => props.plan.slots.filter((s) => Boolean(s.mealTitle.trim() || s.recipeId)).length,
);

const planBReadyCount = computed(
  () => props.plan.slots.filter((s) => Boolean(s.planBTitle.trim() || s.planBRecipeId)).length,
);

const planBRecipes = computed(() =>
  [...props.recipes].sort((a, b) => Number(b.isPlanB) - Number(a.isPlanB)),
);

const mealTabs = computed(() =>
  props.compact && viewMode.value === 'day' ? (visibleDays.value[0]?.slots ?? []) : [],
);

/** Sem escolha: hoje abre na refeição da hora (ou na próxima); outro dia, na primeira. */
const activeMealId = computed(() => {
  const slots = mealTabs.value;
  const chosen = slots.find((s) => s.slotKey === chosenKey.value);
  if (chosen) return chosen.id;
  const now = new Date();
  const minute = now.getHours() * 60 + now.getMinutes();
  const next =
    activeDate.value === todayDateKeyLocal()
      ? slots.find((s) => s.plannedMinute + 60 >= minute)
      : undefined;
  return (next ?? slots[0])?.id;
});

const shownSlots = (slots: MealPlanSlot[]) =>
  mealTabs.value.length > 0 ? slots.filter((s) => s.id === activeMealId.value) : slots;

function selectDay(date: string) {
  activeDate.value = date;
  viewMode.value = 'day';
}

function handleSaveTemplate() {
  const clean = newTemplateName.value.trim();
  if (!clean) return;
  emit('save-template', clean);
  newTemplateName.value = '';
}
</script>
