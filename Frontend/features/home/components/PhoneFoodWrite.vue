<!-- Escrever a refeição como se fala: o app separa os alimentos e a pessoa confere antes de registrar. -->
<template>
  <textarea
    v-model="text"
    class="lf-input"
    maxlength="600"
    aria-label="O que você comeu"
    placeholder="Ex.: 2 ovos mexidos, 1 pão francês e um café com leite"
  />
  <button
    v-if="!parsedDraft"
    type="button"
    class="lf-go"
    :disabled="busy || !text.trim()"
    @click="parseFreeText(text.trim())"
  >
    {{ busy ? 'Separando…' : 'Separar os alimentos' }}
  </button>
  <template v-else>
    <h3 class="lf-heading">
      Confira <small v-if="!numberless && items.length">{{ numberText(kcal) }} kcal</small>
    </h3>
    <ul v-if="items.length" class="lf-list">
      <li v-for="(item, i) in items" :key="`${i}-${item.name}`">
        <span class="lf-item">
          <strong>{{ item.name }}</strong>
          <span class="lf-small">{{ item.unitLabel || `${numberText(item.grams)} g` }}</span>
        </span>
        <button
          type="button"
          class="lf-icon"
          :aria-label="`Tirar ${item.name}`"
          @click="items.splice(i, 1)"
        >
          ✕
        </button>
      </li>
    </ul>
    <p v-else class="lf-text">Nenhum alimento reconhecido. Escreva de outro jeito ou use a busca.</p>
    <p class="lf-small">
      {{ parsedDraft.usedAi ? 'Separado pela IA.' : 'Separado aqui mesmo, sem IA.' }} Tire o que não for.
    </p>
    <div class="lf-row">
      <button type="button" class="lf-plain" :disabled="busy" @click="clearParsedDraft">
        Mudar o texto
      </button>
      <button type="button" class="lf-go" :disabled="busy || !items.length" @click="confirm">
        Registrar {{ items.length || '' }}
      </button>
    </div>
  </template>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import type { LoggedFoodItem } from '../kitchen.types';
import { numberText } from '../phoneHousePages';

const props = defineProps<{ intake: ReturnType<typeof useNutritionIntake>; numberless: boolean }>();
const emit = defineEmits<{ done: [] }>();
const { parsedDraft, busy, parseFreeText, confirmMealLog, clearParsedDraft } = props.intake;

const text = ref('');
const items = ref<LoggedFoodItem[]>([]);
watch(parsedDraft, (draft) => (items.value = draft ? draft.items.map((item) => ({ ...item })) : []));
// o texto mudou: o que foi separado antes já não vale
watch(text, () => clearParsedDraft());
const kcal = computed(() => Math.round(items.value.reduce((sum, item) => sum + item.macros.kcal, 0)));

async function confirm() {
  if (await confirmMealLog(text.value.trim().slice(0, 80), items.value)) emit('done');
}
</script>

<style scoped>
textarea.lf-input {
  min-height: 66px;
}

.lf-list {
  max-height: 34dvh;
  overflow-y: auto;
  scrollbar-width: none;
}
</style>
