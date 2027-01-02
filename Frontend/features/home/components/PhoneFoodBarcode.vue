<!-- O alimento embalado pelo código de barras, com tudo à mão para corrigir antes de registrar. -->
<template>
  <form class="code" @submit.prevent="lookup">
    <input
      v-model="code"
      class="lf-input"
      inputmode="numeric"
      maxlength="32"
      autocomplete="off"
      enterkeyhint="search"
      aria-label="Número do código de barras"
      placeholder="Número embaixo das barras"
    />
    <button type="submit" class="lf-plain" :disabled="busy || code.trim().length < 6">Procurar</button>
  </form>

  <form v-if="barcodeResult" class="product" @submit.prevent="register">
    <p class="lf-small">{{ barcodeResult.message }}</p>
    <label class="lf-field">
      Nome do produto
      <input v-model="name" class="lf-input" maxlength="140" autocomplete="off" />
    </label>
    <p v-if="!numberless" class="lf-small">
      Em 100 g, como está na embalagem. Corrija o que estiver diferente.
    </p>
    <div class="hp-trio">
      <label v-if="numberless" class="lf-field">
        Comi (g)
        <input v-model="grams" class="lf-input" inputmode="decimal" />
      </label>
      <template v-else>
        <label v-for="field in RANGE_FIELDS" :key="field.key" class="lf-field">
          {{ field.label }}{{ field.key === 'kcal' ? '' : ' (g)' }}
          <input v-model="per100[field.key]" class="lf-input" inputmode="decimal" />
        </label>
        <label class="lf-field">
          Comi (g)
          <input v-model="grams" class="lf-input" inputmode="decimal" />
        </label>
      </template>
    </div>
    <div class="lf-row">
      <button type="button" class="lf-plain" :disabled="busy || !ready" @click="keep">
        Guardar correção
      </button>
      <button type="submit" class="lf-go" :disabled="busy || !ready">Registrar</button>
    </div>
  </form>
  <p v-else class="lf-text">
    {{
      busy
        ? 'Procurando o produto…'
        : 'Digite os números que ficam embaixo das barras. Se o produto não existir na base, você preenche o que está na embalagem.'
    }}
  </p>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { scaleFoodToLoggedItem, type useNutritionIntake } from '../composables/useNutritionIntake';
import type { MacroTotals } from '../kitchen.types';
import { numberText, packagedFood, parseNumber, RANGE_FIELDS } from '../phoneHousePages';
import './PhoneHousePages.css';

const props = defineProps<{ intake: ReturnType<typeof useNutritionIntake>; numberless: boolean }>();
const { barcodeResult, busy, lookupBarcode, saveCustomFood, confirmMealLog } = props.intake;

const code = ref('');
const name = ref('');
const grams = ref('100');
const per100 = reactive<Record<keyof MacroTotals, string>>({
  kcal: '0',
  proteinG: '0',
  carbsG: '0',
  fatG: '0',
  fiberG: '0',
});
const lookup = () => lookupBarcode(code.value.replace(/\D/g, ''));

watch(barcodeResult, (found) => {
  if (!found) return;
  name.value = found.food?.name ?? '';
  grams.value = numberText(found.food?.householdMeasures[0]?.grams ?? 100);
  for (const { key } of RANGE_FIELDS)
    per100[key] = String(found.food?.per100g[key] ?? 0).replace('.', ',');
});

const weight = computed(() => parseNumber(grams.value));
const ready = computed(() => !!name.value.trim() && !!weight.value);
const totals = () =>
  Object.fromEntries(
    RANGE_FIELDS.map(({ key }) => [key, parseNumber(per100[key]) ?? 0]),
  ) as unknown as MacroTotals;

function keep() {
  return saveCustomFood({
    name: name.value.trim(),
    barcode: barcodeResult.value!.barcode,
    source: 'open_food_facts_edited',
    sourceAttribution: 'Open Food Facts (corrigido manualmente)',
    per100g: totals(),
    householdMeasures: [{ label: `1 porção (${weight.value} g)`, grams: weight.value }],
  });
}
async function register() {
  const found = barcodeResult.value!;
  if (!ready.value) return;
  const food = packagedFood(found.food, found.barcode, found.sourceAttribution, {
    name: name.value,
    grams: weight.value!,
    per100g: totals(),
  });
  const item = scaleFoodToLoggedItem(food, weight.value!, `${numberText(weight.value!)} g`);
  if (await confirmMealLog(food.name, [item])) {
    barcodeResult.value = null;
    code.value = '';
  }
}
</script>

<style scoped>
.code {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 9px;
}

.product {
  display: grid;
  gap: 9px;
}
</style>
