<!-- A tabela de alimentos: cada medida caseira é um toque que já registra; "gramas" abre a quantidade exata. -->
<template>
  <label class="find">
    <Search :size="17" aria-hidden="true" />
    <input
      v-model="query"
      class="lf-input"
      type="search"
      enterkeyhint="search"
      autocomplete="off"
      aria-label="Procurar alimento"
      placeholder="Ex.: feijão, banana, pão"
    />
  </label>
  <ul v-if="foodResults.length" class="foods">
    <li v-for="food in foodResults" :key="food.id">
      <strong>{{ food.name }}</strong>
      <small v-if="!numberless" class="lf-small">
        {{ numberText(food.per100g.kcal) }} kcal em 100 g
      </small>
      <div v-if="weighing !== food.id" class="tp-chips">
        <button
          v-for="measure in food.householdMeasures.slice(0, 2)"
          :key="measure.label"
          type="button"
          :aria-label="`Registrar ${measure.label} de ${food.name}`"
          :disabled="busy"
          @click="add(food, measure.grams, measure.label)"
        >
          + {{ measure.label }}
        </button>
        <button type="button" :aria-label="`Gramas de ${food.name}`" @click="weigh(food)">gramas</button>
      </div>
      <div v-else class="weigh">
        <PhoneWorkoutStepper
          v-model="grams"
          :label="`Gramas de ${food.name}`"
          unit="gramas"
          :min="1"
          :max="2000"
          :step="10"
        />
        <button
          type="button"
          class="lf-go"
          :disabled="busy"
          @click="add(food, grams, `${numberText(grams)} g`)"
        >
          Registrar
        </button>
      </div>
    </li>
  </ul>
  <p v-else class="lf-text lf-center">
    {{ busy ? 'Procurando…' : 'Nada com esse nome. Tente outra palavra ou a aba Escrever.' }}
  </p>
  <p class="lf-small">Fonte: {{ foodAttribution }}.</p>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Search } from 'lucide-vue-next';
import PhoneWorkoutStepper from '~/features/training/components/PhoneWorkoutStepper.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { scaleFoodToLoggedItem, type useNutritionIntake } from '../composables/useNutritionIntake';
import type { FoodReferenceItem } from '../kitchen.types';
import { numberText } from '../phoneHousePages';

const props = defineProps<{ intake: ReturnType<typeof useNutritionIntake>; numberless: boolean }>();
const { foodResults, foodAttribution, busy, searchFoods, confirmMealLog } = props.intake;

const query = ref('');
let timer: ReturnType<typeof setTimeout> | undefined;
watch(query, (text) => {
  clearTimeout(timer);
  weighing.value = '';
  timer = setTimeout(() => void searchFoods(text.trim()), 350);
});
onMounted(() => void searchFoods(''));
onBeforeUnmount(() => clearTimeout(timer));

const weighing = ref('');
const grams = ref(100);
function weigh(food: FoodReferenceItem) {
  grams.value = food.householdMeasures[0]?.grams ?? 100;
  weighing.value = food.id;
}
async function add(food: FoodReferenceItem, amount: number, label: string) {
  if (await confirmMealLog(food.name, [scaleFoodToLoggedItem(food, amount, label)])) weighing.value = '';
}
</script>

<style scoped>
.find {
  position: relative;
  display: block;
  color: #8a5f2c;
}

.find svg {
  position: absolute;
  top: 15px;
  left: 13px;
}

.find .lf-input {
  padding-left: 40px;
}

/* a lista rola dentro dela: o campo e o "Fechar" ficam à mão */
.foods {
  height: 43dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.foods li {
  display: grid;
  gap: 2px;
  padding: 7px 0 9px;
  border-bottom: 1px solid #d3b27a88;
}

.foods strong {
  font-size: 0.87rem;
  font-weight: 600;
  line-height: 1.25;
}

.foods .tp-chips {
  margin-top: 4px;
}

.foods .tp-chips button {
  flex: 0 1 auto;
}

.weigh {
  --stepper: 54px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 9px;
  align-items: center;
  margin-top: 4px;
}
</style>
