<!--
  A folha de uma refeição: registrar quanto comeu, usar o Plano B, trocar o prato ou dizer que o plano mudou. Depois de
  registrada, a mesma folha acerta a porção e desfaz o registro.
-->
<template>
  <PhoneAcademyBottom :title="slotData.label" close-text="" @close="$emit('close')">
    <p class="lf-small meal-sub">
      {{ dayShort(slotData.date, today) }} às {{ hourText(slotData.plannedMinute) }} ·
      {{ placeText(slotData) }}
    </p>
    <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>

    <template v-if="reading && recipe">
      <h3 class="lf-heading">{{ recipe.title }}</h3>
      <p class="lf-small">{{ recipeLine(recipe) }}</p>
      <ul class="lf-points">
        <li v-for="(item, i) in recipe.ingredients" :key="i">
          {{ item.name }}<template v-if="item.quantity">, {{ amount(item) }}</template>
        </li>
      </ul>
      <p v-if="recipe.instructions" class="lf-text meal-steps">{{ recipe.instructions }}</p>
      <button type="button" class="lf-plain" @click="reading = false">Voltar</button>
    </template>

    <template v-else>
      <div class="lf-box">
        <PhoneHouseMedal :name="tone === 'done' ? 'plate' : 'book'" />
        <div>
          <strong>{{ log?.title || mealOf(slotData) || 'Sem prato escolhido' }}</strong>
          <template v-if="tone === 'done'">Você já comeu.</template>
          <template v-else-if="tone === 'skipped'">Você mudou o plano, e está tudo bem.</template>
          <template v-else-if="!mealOf(slotData)">Nada escolhido para esta hora.</template>
          <template v-else-if="recipe">{{ recipeLine(recipe) }}</template>
          <template v-else>{{ slotData.availableMinutes }} min para comer</template>
        </div>
        <button
          v-if="recipe && tone === 'planned'"
          type="button"
          class="lf-plain"
          @click="reading = true"
        >
          Receita
        </button>
      </div>

      <template v-if="tone === 'planned'">
        <p v-for="warning in slotData.warnings" :key="warning.code" class="lf-notice">
          {{ warning.message }}
        </p>
        <p v-if="slotData.notes" class="lf-small">Nota: {{ slotData.notes }}</p>
      </template>

      <template v-if="(tone === 'planned' && !future) || log">
        <p class="lf-small">Quanto comi</p>
        <div class="portions" role="group" aria-label="Quanto comi">
          <button
            v-for="item in PORTIONS"
            :key="item.value"
            type="button"
            :aria-pressed="shown === item.value"
            :disabled="busy"
            @click="choose(item.value)"
          >
            <svg viewBox="-17 -17 34 34" aria-hidden="true">
              <circle r="15" class="dish" />
              <circle :r="item.radius" class="serving" />
            </svg>
            {{ item.label }}
          </button>
        </div>
      </template>

      <template v-if="tone === 'planned'">
        <div v-if="!future" class="lf-row">
          <button type="button" class="lf-go" :disabled="busy" @click="$emit('ate', portion)">
            <svg class="tick" viewBox="0 0 16 14" aria-hidden="true">
              <path d="M2 7.5L6 11.5L14 2" />
            </svg>
            Comi
          </button>
        </div>
        <div class="lf-row">
          <button
            v-if="slotData.planBTitle || slotData.activeChoice === 'planB'"
            type="button"
            class="lf-plain is-wide"
            :disabled="busy"
            @click="$emit('plan-b')"
          >
            {{ slotData.activeChoice === 'planB' ? 'Voltar ao plano' : 'Usar Plano B' }}
          </button>
          <button
            v-if="!future"
            type="button"
            class="lf-plain is-wide"
            :disabled="busy"
            @click="$emit('other')"
          >
            Comi outra coisa
          </button>
          <button v-else type="button" class="lf-go" :disabled="busy" @click="$emit('change')">
            Trocar o prato
          </button>
        </div>
        <div class="meal-links">
          <button v-if="future" type="button" :disabled="busy" @click="$emit('blank')">
            Deixar sem prato
          </button>
          <template v-else>
            <button type="button" :disabled="busy" @click="$emit('status', 'skipped')">
              Mudei o plano
            </button>
            <button type="button" :disabled="busy" @click="$emit('change')">Trocar</button>
          </template>
          <button type="button" :disabled="busy" @click="$emit('settings')">Ajustes</button>
        </div>
      </template>

      <div v-else class="lf-row">
        <button type="button" class="lf-plain is-wide" :disabled="busy" @click="$emit('undo')">
          {{ tone === 'done' ? 'Desfazer registro' : 'Voltar ao plano' }}
        </button>
        <button
          v-if="tone === 'skipped'"
          type="button"
          class="lf-plain is-wide"
          :disabled="busy"
          @click="$emit('other')"
        >
          Comi outra coisa
        </button>
        <button v-else type="button" class="lf-go" @click="$emit('close')">Pronto</button>
      </div>
    </template>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { hourText } from '~/features/training/phoneTraining';
import type { MealLogItem, MealPlanSlot, MealSlotStatus, NutritionRecipe } from '../kitchen.types';
import {
  activeRecipe,
  amount,
  dayShort,
  mealOf,
  placeText,
  plateTone,
  recipeLine,
} from '../phoneKitchen';
import PhoneHouseMedal from './PhoneHouseMedal.vue';

const props = defineProps<{
  /** "slot" é nome reservado do Vue */
  slotData: MealPlanSlot;
  today: string;
  recipes: NutritionRecipe[];
  log: MealLogItem | null;
  error: string | null;
  busy: boolean;
}>();
const emit = defineEmits<{
  close: [];
  ate: [portion: number];
  portion: [portion: number];
  'plan-b': [];
  other: [];
  change: [];
  undo: [];
  blank: [];
  settings: [];
  status: [status: MealSlotStatus];
}>();

const PORTIONS = [
  { value: 0.5, label: 'Metade', radius: 7 },
  { value: 1, label: 'Uma porção', radius: 9.5 },
  { value: 1.5, label: 'Uma e meia', radius: 11.5 },
];

/** de um dia que ainda vem: dá para mudar o prato, e não para registrar */
const future = computed(() => props.slotData.date > props.today);
const tone = computed(() => plateTone(props.slotData));
const recipe = computed(() => activeRecipe(props.slotData, props.recipes));
const reading = ref(false);
const portion = ref(1);
const shown = computed(() => props.log?.portionMultiplier ?? portion.value);

/** antes de registrar é só a escolha; depois, acerta o registro */
function choose(value: number) {
  if (!props.log) portion.value = value;
  else if (value !== props.log.portionMultiplier) emit('portion', value);
}
</script>

<style scoped src="./PhoneMeal.css"></style>
