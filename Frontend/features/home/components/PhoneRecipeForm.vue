<!-- Nova receita e edição, em duas partes: o prato e, depois, os ingredientes com o preparo. -->
<template>
  <PhoneAcademyBottom
    :title="recipe ? 'Editar receita' : 'Nova receita'"
    close-text=""
    @close="$emit('close')"
  >
    <p class="progress" role="status">
      <i class="on" /><i :class="{ on: part === 2 }" />{{ part }} de 2
    </p>

    <form v-if="part === 1" class="form" @submit.prevent="title.trim() && (part = 2)">
      <label class="lf-field">
        Nome do prato
        <input
          v-model="title"
          class="lf-input"
          maxlength="120"
          autocomplete="off"
          placeholder="Ex.: Carne moída com abóbora"
        />
      </label>
      <div class="tp-pair">
        <PhoneWorkoutStepper
          v-model="minutes"
          label="Minutos de preparo"
          unit="minutos"
          :min="1"
          :max="480"
          :step="5"
        />
        <PhoneWorkoutStepper v-model="servings" label="Porções" unit="porções" :min="1" :max="50" />
      </div>
      <div class="traits" role="group" aria-label="Como é este prato">
        <button
          v-for="item in TRAITS"
          :key="item.id"
          type="button"
          :aria-pressed="traits[item.id]"
          @click="traits[item.id] = !traits[item.id]"
        >
          <span aria-hidden="true">{{ traits[item.id] ? '✓' : '' }}</span
          >{{ item.label }}
        </button>
      </div>
      <div class="hp-trio">
        <label class="lf-field">
          Geladeira (dias)
          <input v-model="fridge" class="lf-input" inputmode="numeric" placeholder="–" />
        </label>
        <label class="lf-field" :class="{ off: !traits.canFreeze }">
          Freezer (dias)
          <input
            v-model="freezer"
            class="lf-input"
            inputmode="numeric"
            placeholder="–"
            :disabled="!traits.canFreeze"
          />
        </label>
        <label v-if="!numberless" class="lf-field">
          Custo (R$)
          <input v-model="cost" class="lf-input" inputmode="decimal" placeholder="–" />
        </label>
      </div>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="!title.trim()">Ingredientes</button>
      </div>
    </form>

    <div v-else class="form">
      <ul v-if="ingredients.length" class="items">
        <li v-for="(item, i) in ingredients" :key="`${i}-${item.name}`">
          <button type="button" class="item" :aria-label="`Mudar ${item.name}`" @click="change(i)">
            {{ item.name }} <b>{{ amount(item) }}</b>
          </button>
          <button
            type="button"
            class="lf-icon"
            :aria-label="`Tirar ${item.name}`"
            @click="ingredients.splice(i, 1)"
          >
            ✕
          </button>
        </li>
      </ul>
      <form class="adder" @submit.prevent="put">
        <input
          ref="nameField"
          v-model="name"
          class="lf-input"
          maxlength="100"
          autocomplete="off"
          aria-label="Ingrediente"
          placeholder="Ingrediente"
        />
        <div class="hp-trio">
          <label class="lf-field">
            Quantidade
            <input v-model="quantity" class="lf-input" inputmode="decimal" />
          </label>
          <label class="lf-field">
            Medida
            <input v-model="unit" class="lf-input" maxlength="32" autocomplete="off" />
          </label>
          <PhoneTrainingSelect v-model="aisle" :options="AISLES" label="Seção" />
        </div>
        <button type="submit" class="lf-plain" :disabled="!name.trim()">+ Pôr ingrediente</button>
      </form>
      <label class="lf-field">
        Preparo, um passo por linha
        <textarea
          v-model="steps"
          class="lf-input"
          maxlength="4000"
          placeholder="Ex.: Refogue a cebola e o alho."
        />
      </label>
      <p v-if="failed && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="part = 1">Voltar</button>
        <button type="button" class="lf-go" :disabled="busy" @click="submit">
          {{ busy ? 'Guardando…' : 'Guardar receita' }}
        </button>
      </div>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneTrainingSelect from '~/features/training/components/PhoneTrainingSelect.vue';
import PhoneWorkoutStepper from '~/features/training/components/PhoneWorkoutStepper.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import type { GroceryAisle, NutritionRecipe, RecipeIngredient } from '../kitchen.types';
import { parseNumber } from '../phoneHousePages';
import { amount } from '../phoneKitchen';
import './PhoneHousePages.css';

const props = defineProps<{
  recipe?: NutritionRecipe;
  numberless: boolean;
  busy: boolean;
  error: string | null;
  save: (payload: Partial<NutritionRecipe>) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const TRAITS = [
  { id: 'portable', label: 'Vai de marmita' },
  { id: 'needsReheat', label: 'Precisa esquentar' },
  { id: 'isPlanB', label: 'Serve de Plano B' },
  { id: 'canFreeze', label: 'Pode congelar' },
] as const;
const AISLES: Array<{ id: GroceryAisle; label: string }> = [
  { id: 'produce', label: 'Hortifrúti' },
  { id: 'meat', label: 'Açougue' },
  { id: 'dairy', label: 'Laticínios' },
  { id: 'pantry', label: 'Mercearia' },
  { id: 'frozen', label: 'Congelados' },
  { id: 'bakery', label: 'Padaria' },
  { id: 'other', label: 'Outros' },
];

const text = (value: number | null | undefined) =>
  value == null ? '' : String(value).replace('.', ',');
const start = props.recipe;
const part = ref<1 | 2>(1);
const title = ref(start?.title ?? '');
const minutes = ref(start?.prepMinutes ?? 20);
const servings = ref(start?.servings ?? 2);
const traits = reactive({
  portable: start?.portable ?? true,
  needsReheat: start?.needsReheat ?? true,
  isPlanB: start?.isPlanB ?? false,
  canFreeze: start?.canFreeze ?? false,
});
const fridge = ref(text(start ? start.shelfLifeDays : 4));
const freezer = ref(text(start?.freezerDays));
const cost = ref(text(start?.estimatedCostBrl));
const steps = ref(start?.instructions ?? '');

const ingredients = ref<RecipeIngredient[]>((start?.ingredients ?? []).map((item) => ({ ...item })));
const nameField = ref<HTMLInputElement | null>(null);
const name = ref('');
const quantity = ref('1');
const unit = ref('un');
const aisle = ref<GroceryAisle>('produce');
function put() {
  if (!name.value.trim()) return;
  ingredients.value.push({
    name: name.value.trim(),
    quantity: parseNumber(quantity.value) ?? 0,
    unit: unit.value.trim(),
    aisle: aisle.value,
  });
  name.value = '';
  quantity.value = '1';
  nameField.value?.focus();
}
/** o ingrediente volta para os campos, para corrigir */
function change(index: number) {
  put();
  const [item] = ingredients.value.splice(index, 1);
  if (!item) return;
  name.value = item.name;
  quantity.value = text(item.quantity);
  unit.value = item.unit;
  aisle.value = item.aisle;
}

/** dias inteiros, dentro do que o servidor guarda */
function wholeDays(value: string, max: number): number | null {
  const days = Math.round(parseNumber(value) ?? 0);
  return days ? Math.min(max, days) : null;
}

const failed = ref(false);
async function submit() {
  // o ingrediente escrito e ainda não posto também conta
  put();
  failed.value = false;
  const saved = await props.save({
    title: title.value.trim(),
    prepMinutes: minutes.value,
    servings: servings.value,
    ...traits,
    shelfLifeDays: wholeDays(fridge.value, 30),
    freezerDays: traits.canFreeze ? wholeDays(freezer.value, 365) : null,
    estimatedCostBrl: parseNumber(cost.value),
    ingredients: ingredients.value,
    instructions: steps.value.trim(),
  });
  if (saved) emit('close');
  else failed.value = true;
}
</script>

<style scoped>
.form {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.progress {
  display: flex;
  gap: 8px;
  align-items: center;
  color: #6d4c2c;
  font-size: 0.76rem;
}

.progress i {
  flex: 1;
  height: 5px;
  border-radius: 9px;
  background: #dcc18f;
}

.progress .on {
  background: #a33322;
}

.traits {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}

.traits button {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  min-height: 46px;
  padding: 0 6px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  color: #6b3a12;
  font: 600 0.79rem var(--font-guild-body);
}

.traits [aria-pressed='true'] {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #6d2014);
  color: #fdeec6;
}

.off {
  opacity: 0.5;
}

.items {
  max-height: 25dvh;
  overflow-y: auto;
  scrollbar-width: none;
}

.items li {
  display: flex;
  align-items: center;
  border-bottom: 1px solid #d3b27a88;
}

.item {
  display: flex;
  flex: 1;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
  min-height: 44px;
  color: #3a2412;
  font: 500 0.85rem/1.25 var(--font-guild-body);
  overflow-wrap: anywhere;
  text-align: left;
}

.item b {
  flex: none;
}

.adder {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1.25px dashed #a67e48;
  border-radius: 12px;
}

.adder .hp-trio {
  align-items: end;
}

textarea.lf-input {
  min-height: 62px;
  max-height: 20dvh;
}
</style>
