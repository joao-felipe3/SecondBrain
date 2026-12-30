<template>
  <div class="progress-section-card">
    <div class="kitchen-toolbar">
      <h3>🥗 Registrar alimento (TACO, Código de Barras ou Texto Livre)</h3>
      <div class="slot-quick-actions">
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': mode === 'taco' }"
          @click="mode = 'taco'"
        >
          🇧🇷 Base TACO
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': mode === 'barcode' }"
          @click="mode = 'barcode'"
        >
          🏷️ Código de barras
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': mode === 'text' }"
          @click="mode = 'text'"
        >
          ✍️ Texto livre
        </button>
      </div>
    </div>

    <!-- Base Brasileira TACO -->
    <div v-if="mode === 'taco'" class="composer-block">
      <p class="kitchen-muted">Fonte: {{ foodAttribution }} · com medidas caseiras brasileiras.</p>
      <form class="template-save-form" @submit.prevent="emit('search-foods', query)">
        <input
          v-model="query"
          type="search"
          class="kitchen-input"
          placeholder="Buscar alimento (ex.: arroz, feijão, ovo, banana)..."
          aria-label="Buscar na base brasileira TACO"
        />
        <button type="submit" class="kitchen-btn is-secondary is-sm" :disabled="busy">Buscar</button>
      </form>

      <div v-if="foods.length > 0" class="taco-results-list">
        <div v-for="f in foods.slice(0, 8)" :key="f.id" class="taco-food-row">
          <div>
            <strong>{{ f.name }}</strong>
            <span class="kitchen-muted">
              · {{ FOOD_SOURCE_LABELS[f.source] }}
              <template v-if="!numberlessMode">
                · {{ f.per100g.kcal }} kcal / 100g (P {{ f.per100g.proteinG }}g · C
                {{ f.per100g.carbsG }}g · G {{ f.per100g.fatG }}g)
              </template>
            </span>
          </div>
          <div class="slot-quick-actions">
            <button
              v-for="m in f.householdMeasures.slice(0, 2)"
              :key="m.label"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-log-food="`${f.id}-${m.grams}`"
              @click="logFoodMeasure(f, m.grams, m.label)"
            >
              + {{ m.label }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Código de barras (Open Food Facts + correção manual) -->
    <div v-else-if="mode === 'barcode'" class="composer-block">
      <form class="template-save-form" @submit.prevent="emit('lookup-barcode', barcodeInput)">
        <input
          v-model="barcodeInput"
          type="text"
          class="kitchen-input"
          placeholder="Digite o código de barras (EAN-13, ex.: 7891000100103)"
          aria-label="Código de barras do produto"
        />
        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy || barcodeInput.trim().length < 8"
          data-action="lookup-barcode"
        >
          Consultar
        </button>
      </form>

      <div v-if="barcodeResult" class="recipe-form">
        <p class="kitchen-muted">
          <strong>Origem:</strong> {{ barcodeResult.sourceAttribution }} — {{ barcodeResult.message }}
        </p>
        <div class="editor-grid">
          <label>
            <span>Nome do produto (editável)</span>
            <input v-model="editFood.name" type="text" class="kitchen-input" />
          </label>
          <label>
            <span>Porção consumida (g)</span>
            <input
              v-model.number="editFood.grams"
              type="number"
              min="1"
              max="2000"
              class="kitchen-input"
            />
          </label>
          <label v-if="!numberlessMode">
            <span>kcal / 100g</span>
            <input v-model.number="editFood.kcal" type="number" min="0" class="kitchen-input" />
          </label>
          <label v-if="!numberlessMode">
            <span>Proteína (g / 100g)</span>
            <input
              v-model.number="editFood.proteinG"
              type="number"
              min="0"
              step="0.1"
              class="kitchen-input"
            />
          </label>
          <label v-if="!numberlessMode">
            <span>Carbo (g / 100g)</span>
            <input
              v-model.number="editFood.carbsG"
              type="number"
              min="0"
              step="0.1"
              class="kitchen-input"
            />
          </label>
          <label v-if="!numberlessMode">
            <span>Gordura (g / 100g)</span>
            <input
              v-model.number="editFood.fatG"
              type="number"
              min="0"
              step="0.1"
              class="kitchen-input"
            />
          </label>
        </div>
        <div class="editor-footer">
          <button
            type="button"
            class="kitchen-btn is-secondary is-sm"
            :disabled="busy || !editFood.name.trim()"
            data-action="save-barcode-correction"
            @click="saveBarcodeCorrection"
          >
            Salvar correção no catálogo
          </button>
          <button
            type="button"
            class="kitchen-btn is-primary is-sm"
            :disabled="busy || !editFood.name.trim()"
            data-action="log-barcode-item"
            @click="logEditedBarcode"
          >
            Registrar porção
          </button>
        </div>
      </div>
    </div>

    <!-- Texto livre (IA opcional, SEMPRE confirmado antes de salvar — Item 16) -->
    <div v-else class="composer-block">
      <form class="template-save-form" @submit.prevent="emit('parse-text', freeText)">
        <input
          v-model="freeText"
          type="text"
          class="kitchen-input"
          placeholder='Ex.: "2 ovos e 1 pão francês com café"'
          aria-label="Descreva o que você comeu"
        />
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy || !freeText.trim()"
          data-action="parse-free-text"
        >
          Interpretar
        </button>
      </form>

      <div v-if="parsedDraft" class="recipe-form" data-parsed-confirmation="true">
        <p class="kitchen-muted">
          <strong>{{ parsedDraft.usedAi ? '✨ IA' : '🇧🇷 Base TACO local' }}:</strong>
          {{ parsedDraft.note }}
        </p>

        <ul v-if="draftItems.length > 0" class="evolution-list">
          <li v-for="(it, idx) in draftItems" :key="idx" class="evolution-row">
            <span>
              <strong>{{ it.name }}</strong> · {{ it.unitLabel }}
              <template v-if="!numberlessMode">
                ({{ it.macros.kcal }} kcal · P {{ it.macros.proteinG }}g)
              </template>
            </span>
            <button type="button" class="kitchen-btn is-ghost is-xs" @click="draftItems.splice(idx, 1)">
              ✕
            </button>
          </li>
        </ul>
        <p v-else class="kitchen-muted">Nenhum item reconhecido — tente separar por vírgula.</p>

        <div class="editor-footer">
          <button
            type="button"
            class="kitchen-btn is-primary is-sm"
            :disabled="busy || draftItems.length === 0"
            data-action="confirm-parsed-meal"
            @click="confirmParsed"
          >
            ✅ Confirmar e salvar registro
          </button>
          <button type="button" class="kitchen-btn is-ghost is-sm" @click="emit('clear-draft')">
            Cancelar
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { scaleFoodToLoggedItem } from '../composables/useNutritionIntake';
import {
  FOOD_SOURCE_LABELS,
  type BarcodeLookupResult,
  type FoodReferenceItem,
  type LoggedFoodItem,
  type ParsedMealDraftResult,
} from '../kitchen.types';

const props = defineProps<{
  foods: FoodReferenceItem[];
  foodAttribution: string;
  barcodeResult: BarcodeLookupResult | null;
  parsedDraft: ParsedMealDraftResult | null;
  numberlessMode: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  'search-foods': [query: string];
  'lookup-barcode': [barcode: string];
  'save-custom-food': [payload: Record<string, unknown>];
  'parse-text': [text: string];
  'confirm-meal': [title: string, items: LoggedFoodItem[]];
  'clear-draft': [];
}>();

const mode = ref<'taco' | 'barcode' | 'text'>('taco');
const query = ref('');
const barcodeInput = ref('');
const freeText = ref('');
const draftItems = ref<LoggedFoodItem[]>([]);

const editFood = reactive({
  name: '',
  grams: 100,
  kcal: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
});

watch(
  () => props.barcodeResult,
  (res) => {
    if (!res) return;
    editFood.name = res.food?.name ?? `Produto ${res.barcode}`;
    editFood.grams = res.food?.householdMeasures[0]?.grams ?? 100;
    editFood.kcal = res.food?.per100g.kcal ?? 0;
    editFood.proteinG = res.food?.per100g.proteinG ?? 0;
    editFood.carbsG = res.food?.per100g.carbsG ?? 0;
    editFood.fatG = res.food?.per100g.fatG ?? 0;
    editFood.fiberG = res.food?.per100g.fiberG ?? 0;
  },
);

watch(
  () => props.parsedDraft,
  (draft) => {
    draftItems.value = draft ? draft.items.map((i) => ({ ...i })) : [];
  },
);

function logFoodMeasure(food: FoodReferenceItem, grams: number, label: string) {
  emit('confirm-meal', food.name, [scaleFoodToLoggedItem(food, grams, label)]);
}

function saveBarcodeCorrection() {
  if (!props.barcodeResult || !editFood.name.trim()) return;
  emit('save-custom-food', {
    name: editFood.name.trim(),
    barcode: props.barcodeResult.barcode,
    source: 'open_food_facts_edited',
    sourceAttribution: 'Open Food Facts (corrigido manualmente)',
    per100g: {
      kcal: editFood.kcal,
      proteinG: editFood.proteinG,
      carbsG: editFood.carbsG,
      fatG: editFood.fatG,
      fiberG: editFood.fiberG,
    },
    householdMeasures: [{ label: `1 porção (${editFood.grams} g)`, grams: editFood.grams }],
  });
}

function logEditedBarcode() {
  if (!props.barcodeResult || !editFood.name.trim()) return;
  const fakeFood: FoodReferenceItem = {
    id: props.barcodeResult.food?.id ?? `off:${props.barcodeResult.barcode}`,
    name: editFood.name.trim(),
    category: 'Código de barras',
    barcode: props.barcodeResult.barcode,
    source: props.barcodeResult.found ? 'open_food_facts' : 'manual',
    sourceAttribution: props.barcodeResult.sourceAttribution,
    reliableMicronutrients: false,
    per100g: {
      kcal: editFood.kcal,
      proteinG: editFood.proteinG,
      carbsG: editFood.carbsG,
      fatG: editFood.fatG,
      fiberG: editFood.fiberG,
    },
    microsPer100g: {
      ironMg: 0,
      calciumMg: 0,
      potassiumMg: 0,
      vitaminCMg: 0,
      vitaminDMcg: 0,
      vitaminB12Mcg: 0,
      magnesiumMg: 0,
      sodiumMg: 0,
    },
    householdMeasures: [{ label: `${editFood.grams} g`, grams: editFood.grams }],
  };
  emit('confirm-meal', fakeFood.name, [
    scaleFoodToLoggedItem(fakeFood, editFood.grams, `${editFood.grams} g`),
  ]);
}

function confirmParsed() {
  if (draftItems.value.length === 0) return;
  emit(
    'confirm-meal',
    freeText.value.trim().slice(0, 80) || 'Refeição por texto livre',
    draftItems.value,
  );
  freeText.value = '';
}
</script>
