<!-- Escolher o prato de uma refeição: as receitas que cabem no horário primeiro, todas ao buscar, ou só um nome. -->
<template>
  <PhoneAcademyBottom
    :title="`${slotData.label} de ${dayShort(slotData.date, today).toLowerCase()}`"
    @close="$emit('close')"
  >
    <p class="lf-small meal-sub">{{ place }}</p>
    <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>

    <label class="finder">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 2.5a6 6 0 1 0 .01 0zM13 13l5 5" /></svg>
      <input
        v-model="query"
        type="text"
        class="lf-input"
        maxlength="140"
        placeholder="Buscar ou escrever um prato"
        aria-label="Buscar ou escrever um prato"
        enterkeyhint="done"
        @keydown.enter.prevent="typed && write()"
      />
    </label>

    <div v-if="typed" class="lf-row">
      <button type="button" class="lf-go" :disabled="busy" @click="write">
        <span class="go-text">Usar “{{ typed }}”</span>
      </button>
    </div>

    <template v-if="shown.length">
      <p class="lf-small">{{ heading }}</p>
      <ul class="picks">
        <li v-for="recipe in shown" :key="recipe.id">
          <button type="button" :disabled="busy" @click="pick(recipe)">
            <PhoneMealPlate tone="planned" :food="foodOf(recipe.title) ?? 'lunch'" />
            <span>
              <strong>{{ recipe.title }}</strong>
              <small>{{ recipeLine(recipe) }}</small>
              <small v-if="clashes(recipe, profile).length" class="clash">
                tem {{ clashes(recipe, profile).join(', ') }}
              </small>
            </span>
            <i aria-hidden="true">›</i>
          </button>
        </li>
      </ul>
    </template>
    <p v-else-if="!typed" class="lf-text">
      {{
        recipes.length
          ? 'Nenhuma receita sua cabe neste horário. Escreva um prato ou veja todas.'
          : 'Você ainda não guardou receitas. Escreva o nome do prato e pronto.'
      }}
    </p>

    <div v-if="!typed" class="meal-links">
      <button v-if="!all && shown.length < recipes.length" type="button" @click="all = true">
        {{ recipes.length === 1 ? 'Ver a receita guardada' : `Ver as ${recipes.length} receitas` }}
      </button>
      <button type="button" :disabled="busy" @click="$emit('settings')">Hora, lugar e Plano B</button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { HealthProfile, MealPlanSlot, NutritionRecipe } from '../kitchen.types';
import { clashes, dayShort, fittingRecipes, foodOf, placeText, recipeLine } from '../phoneKitchen';
import PhoneMealPlate from './PhoneMealPlate.vue';

const props = defineProps<{
  slotData: MealPlanSlot;
  today: string;
  recipes: NutritionRecipe[];
  profile: HealthProfile | null;
  error: string | null;
  busy: boolean;
}>();
const emit = defineEmits<{
  close: [];
  pick: [meal: { recipeId: string | null; mealTitle: string }];
  settings: [];
}>();

const SHOWN = 4;
const query = ref('');
const all = ref(false);
const typed = computed(() => query.value.trim());
const place = computed(() => {
  const where = placeText(props.slotData);
  return `${where[0]!.toUpperCase()}${where.slice(1)}, com ${props.slotData.availableMinutes} min`;
});

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const shown = computed(() => {
  if (typed.value) {
    return props.recipes.filter((r) => plain(r.title).includes(plain(typed.value))).slice(0, SHOWN);
  }
  return all.value
    ? props.recipes
    : fittingRecipes(props.recipes, props.slotData, props.profile).slice(0, SHOWN);
});
const heading = computed(() => {
  if (typed.value) return 'Nas suas receitas';
  return all.value ? 'Todas as suas receitas' : 'Cabem neste horário';
});

const pick = (recipe: NutritionRecipe) => emit('pick', { recipeId: recipe.id, mealTitle: recipe.title });
const write = () => emit('pick', { recipeId: null, mealTitle: typed.value });
</script>

<style scoped src="./PhoneMeal.css"></style>
