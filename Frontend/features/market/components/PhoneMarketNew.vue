<!-- Um item posto à mão na lista. -->
<template>
  <PhoneAcademyBottom title="Novo item" close-text="" @close="$emit('close')">
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <form class="new-item" @submit.prevent="save">
      <label class="lf-field">
        O que falta
        <input
          v-model="name"
          class="lf-input"
          maxlength="100"
          autocomplete="off"
          placeholder="Ex.: café"
        />
      </label>
      <PhoneAmountFields v-model:quantity="quantity" v-model:unit="unit" />
      <PhoneAislePick v-model="aisle" />
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy || !name.trim() || !amount">
          Pôr na lista
        </button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { GroceryAisle } from '~/features/home/kitchen.types';
import { parseNumber } from '~/features/home/phoneHousePages';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import PhoneAislePick from './PhoneAislePick.vue';
import PhoneAmountFields from './PhoneAmountFields.vue';

const props = defineProps<{
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
}>();
const emit = defineEmits<{ close: [] }>();
const { busy, error, addShoppingItem } = props.market;
error.value = null;

const name = ref('');
const quantity = ref('1');
const unit = ref('un');
const aisle = ref<GroceryAisle>('pantry');
const amount = computed(() => parseNumber(quantity.value));

async function save() {
  const payload = {
    name: name.value.trim(),
    quantity: amount.value,
    unit: unit.value.trim() || 'un',
    aisle: aisle.value,
  };
  if (await props.marks.enqueue(() => addShoppingItem(payload))) emit('close');
}
</script>

<style scoped>
.new-item {
  display: grid;
  gap: 10px;
}
</style>
