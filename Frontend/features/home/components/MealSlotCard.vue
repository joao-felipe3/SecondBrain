<template>
  <div
    class="meal-slot-card"
    :class="{
      'is-plan-b': mealSlot.activeChoice === 'planB',
      'is-done': mealSlot.status === 'done',
      'is-skipped': mealSlot.status === 'skipped',
    }"
    :data-slot-id="mealSlot.id"
  >
    <div class="slot-head">
      <div class="slot-time-title">
        <span class="slot-time">{{ formatMinuteOfDay(mealSlot.plannedMinute) }}</span>
        <strong>{{ mealSlot.label }}</strong>
        <span v-if="mealSlot.activeChoice === 'planB'" class="slot-badge is-plan-b">
          ⚡ Plano B ativo
        </span>
      </div>
      <button type="button" class="kitchen-btn is-ghost is-xs" @click="toggleEdit">
        {{ editing ? 'Fechar' : 'Editar' }}
      </button>
    </div>

    <div class="slot-context-row">
      <span class="context-chip">{{ LOCATION_LABELS[mealSlot.location] }}</span>
      <span class="context-chip">⏱️ {{ mealSlot.availableMinutes }} min</span>
      <span class="context-chip">
        {{ mealSlot.canReheat ? '🔥 Esquenta' : '❄️ Sem esquentar' }}
      </span>
    </div>

    <p v-if="mealSlot.routineHint" class="slot-routine-hint">Rotina: {{ mealSlot.routineHint }}</p>

    <div class="slot-meal-body">
      <p class="slot-active-meal">
        <template v-if="activeMealLabel">{{ activeMealLabel }}</template>
        <span v-else class="kitchen-muted">Ainda sem refeição escolhida</span>
      </p>
      <p v-if="mealSlot.planBTitle && mealSlot.activeChoice === 'primary'" class="slot-planb-preview">
        ⚡ Plano B pronto: {{ mealSlot.planBTitle }}
      </p>
      <p v-else-if="mealSlot.mealTitle && mealSlot.activeChoice === 'planB'" class="slot-planb-preview">
        Plano original: {{ mealSlot.mealTitle }}
      </p>
    </div>

    <ul v-if="mealSlot.warnings.length > 0" class="slot-warnings">
      <li v-for="w in mealSlot.warnings" :key="w.code">⚠️ {{ w.message }}</li>
    </ul>

    <div class="slot-quick-actions">
      <button
        v-if="activeMealLabel && mealSlot.status !== 'done'"
        type="button"
        class="kitchen-btn is-primary is-xs"
        :disabled="busy"
        data-action="log-planned-slot"
        @click="emit('log-slot', mealSlot.id)"
      >
        ✅ Comi (1 toque)
      </button>

      <button
        v-if="mealSlot.planBTitle || mealSlot.planBRecipeId"
        type="button"
        class="kitchen-btn is-planb is-xs"
        :disabled="busy"
        data-action="toggle-plan-b"
        @click="emit('toggle-plan-b', mealSlot.id)"
      >
        {{ mealSlot.activeChoice === 'planB' ? '↩️ Voltar ao plano' : '⚡ Usar Plano B' }}
      </button>

      <select
        :value="mealSlot.status"
        class="kitchen-select is-xs"
        :aria-label="`Status de ${mealSlot.label}`"
        :disabled="busy"
        @change="onStatusChange"
      >
        <option v-for="(label, key) in STATUS_LABELS" :key="key" :value="key">
          {{ label }}
        </option>
      </select>
    </div>

    <form v-if="editing" class="slot-editor" @submit.prevent="saveEdit">
      <div class="editor-grid">
        <label>
          <span>Receita planejada</span>
          <select v-model="draft.recipeId" class="kitchen-select" @change="onPickPrimary">
            <option value="">Texto livre / sem receita</option>
            <option v-for="r in recipes" :key="r.id" :value="r.id">
              {{ r.title }} ({{ r.prepMinutes }} min)
            </option>
          </select>
        </label>

        <label>
          <span>O que vai comer</span>
          <input
            v-model="draft.mealTitle"
            type="text"
            class="kitchen-input"
            placeholder="Ex.: Frango com arroz e brócolis"
            maxlength="140"
          />
        </label>

        <label>
          <span>⚡ Plano B (receita rápida/rua)</span>
          <select v-model="draft.planBRecipeId" class="kitchen-select" @change="onPickPlanB">
            <option value="">Texto livre / opção de rua</option>
            <option v-for="r in planBRecipes" :key="r.id" :value="r.id">
              {{ r.isPlanB ? '⚡ ' : '' }}{{ r.title }}
            </option>
          </select>
        </label>

        <label>
          <span>Descrição do Plano B</span>
          <input
            v-model="draft.planBTitle"
            type="text"
            class="kitchen-input"
            placeholder="Ex.: Sanduíche natural + iogurte"
            maxlength="140"
          />
        </label>

        <label>
          <span>Onde vai estar</span>
          <select v-model="draft.location" class="kitchen-select">
            <option v-for="(label, key) in LOCATION_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>

        <label>
          <span>Tempo disponível (min)</span>
          <input
            v-model.number="draft.availableMinutes"
            type="number"
            min="5"
            max="180"
            class="kitchen-input"
          />
        </label>
      </div>

      <label class="kitchen-checkbox">
        <input v-model="draft.canReheat" type="checkbox" />
        <span>Há como esquentar a comida neste local</span>
      </label>

      <label>
        <span>Nota logística</span>
        <input
          v-model="draft.notes"
          type="text"
          class="kitchen-input"
          placeholder="Ex.: Levar talher ou descongelar na véspera"
          maxlength="300"
        />
      </label>

      <div class="editor-footer">
        <button type="submit" class="kitchen-btn is-primary is-sm" :disabled="busy">
          Salvar horário
        </button>
        <button type="button" class="kitchen-btn is-ghost is-sm" @click="editing = false">
          Cancelar
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import {
  formatMinuteOfDay,
  LOCATION_LABELS,
  STATUS_LABELS,
  type MealLocation,
  type MealPlanSlot,
  type MealSlotStatus,
  type NutritionRecipe,
} from '../kitchen.types';

const props = defineProps<{
  mealSlot: MealPlanSlot;
  recipes: NutritionRecipe[];
  planBRecipes: NutritionRecipe[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'update-slot': [slotId: string, payload: Record<string, unknown>];
  'toggle-plan-b': [slotId: string];
  'log-slot': [slotId: string];
}>();

const editing = ref(false);
const draft = reactive({
  recipeId: '',
  mealTitle: '',
  planBRecipeId: '',
  planBTitle: '',
  location: 'home' as MealLocation,
  availableMinutes: 30,
  canReheat: true,
  notes: '',
});

const activeMealLabel = computed(() =>
  props.mealSlot.activeChoice === 'planB'
    ? props.mealSlot.planBTitle || props.mealSlot.mealTitle
    : props.mealSlot.mealTitle,
);

function toggleEdit() {
  if (editing.value) {
    editing.value = false;
    return;
  }
  draft.recipeId = props.mealSlot.recipeId ?? '';
  draft.mealTitle = props.mealSlot.mealTitle;
  draft.planBRecipeId = props.mealSlot.planBRecipeId ?? '';
  draft.planBTitle = props.mealSlot.planBTitle;
  draft.location = props.mealSlot.location;
  draft.availableMinutes = props.mealSlot.availableMinutes;
  draft.canReheat = props.mealSlot.canReheat;
  draft.notes = props.mealSlot.notes;
  editing.value = true;
}

function onPickPrimary() {
  const found = props.recipes.find((r) => r.id === draft.recipeId);
  if (found) draft.mealTitle = found.title;
}

function onPickPlanB() {
  const found = props.recipes.find((r) => r.id === draft.planBRecipeId);
  if (found) draft.planBTitle = found.title;
}

function saveEdit() {
  emit('update-slot', props.mealSlot.id, {
    recipeId: draft.recipeId || null,
    mealTitle: draft.mealTitle,
    planBRecipeId: draft.planBRecipeId || null,
    planBTitle: draft.planBTitle,
    location: draft.location,
    availableMinutes: draft.availableMinutes,
    canReheat: draft.canReheat,
    notes: draft.notes,
  });
  editing.value = false;
}

function onStatusChange(event: Event) {
  const target = event.target as HTMLSelectElement;
  emit('update-slot', props.mealSlot.id, { status: target.value as MealSlotStatus });
}
</script>
