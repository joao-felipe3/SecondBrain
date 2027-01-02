<!-- Pôr uma receita no cardápio: a semana, o dia e a refeição. -->
<template>
  <PhoneAcademyBottom title="Pôr no cardápio" close-text="Voltar" @close="$emit('close')">
    <p class="lf-small sub">{{ recipe.title }}</p>
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <PhoneAcademySeg
      :model-value="next ? 'next' : 'this'"
      :options="WEEKS"
      label="Semana"
      :disabled="busy"
      @update:model-value="pickWeek($event === 'next')"
    />
    <PhoneTrainingDays v-model="date" :days="days" label="Dia" :disabled="busy" />
    <ul class="hp-meals">
      <li v-for="slot in slots" :key="slot.id">
        <button
          type="button"
          class="hp-meal"
          :disabled="busy || slot.status === 'done'"
          @click="place(slot)"
        >
          <PhoneMealPlate :tone="plateTone(slot)" :food="plateFood(slot)" />
          <span>
            <strong>{{ slot.label }} · {{ hourText(slot.plannedMinute) }}</strong>
            <small>{{ line(slot) }}</small>
          </span>
          <em>{{ slot.status === 'done' ? 'comido' : mealOf(slot) ? 'trocar' : 'pôr' }}</em>
        </button>
      </li>
    </ul>
    <p v-if="!slots.length" class="lf-text">{{ busy ? 'Buscando a semana…' : 'A semana não abriu.' }}</p>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import PhoneTrainingDays from '~/features/training/components/PhoneTrainingDays.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { hourText } from '~/features/training/phoneTraining';
import { weekDays } from '~/features/training/phoneTrainingPages';
import type { useKitchen } from '../composables/useKitchen';
import {
  shiftDateKey,
  todayDateKeyLocal,
  todayMondayKey,
  type MealPlanSlot,
  type NutritionRecipe,
} from '../kitchen.types';
import { daySlots, mealOf, placeText, plateFood, plateTone } from '../phoneKitchen';
import PhoneMealPlate from './PhoneMealPlate.vue';
import './PhoneHousePages.css';

const props = defineProps<{ recipe: NutritionRecipe; kitchen: ReturnType<typeof useKitchen> }>();
const emit = defineEmits<{ close: []; placed: [] }>();
const { weekPlan, busy, notice, error, loadWeek, updateSlot } = props.kitchen;
error.value = null;

const WEEKS = [
  { id: 'this', label: 'Esta semana' },
  { id: 'next', label: 'Semana que vem' },
] as const;
const today = todayDateKeyLocal();
const next = ref(false);
const date = ref(today);
const monday = computed(() => shiftDateKey(todayMondayKey(), next.value ? 7 : 0));
const days = computed(() => weekDays(null, monday.value, today));
const slots = computed(() =>
  weekPlan.value?.weekStart === monday.value ? daySlots(weekPlan.value, date.value) : [],
);

async function pickWeek(later: boolean) {
  next.value = later;
  date.value = later ? monday.value : today;
  if (weekPlan.value?.weekStart !== monday.value) await loadWeek(monday.value);
}
onMounted(() => pickWeek(false));

function line(slot: MealPlanSlot): string {
  const meal = mealOf(slot);
  if (meal) return meal;
  const away = slot.location !== 'home' && !props.recipe.portable;
  return away
    ? `${placeText(slot)}, e este prato não viaja bem`
    : `${placeText(slot)}, com ${slot.availableMinutes} min`;
}

async function place(slot: MealPlanSlot) {
  const saved = await updateSlot(slot.id, {
    recipeId: props.recipe.id,
    mealTitle: props.recipe.title,
    activeChoice: 'primary',
    status: 'planned',
  });
  if (!saved) return;
  notice.value = `${props.recipe.title} está no cardápio.`;
  emit('placed');
}
</script>

<style scoped>
.sub {
  margin-top: -6px;
}

.hp-meal:disabled {
  opacity: 0.6;
}
</style>
