<!-- Um item da lista aberto: o que o cardápio pede, o que já tem em casa e para qual prato é. -->
<template>
  <PhoneAcademyBottom :title="item.name" @close="$emit('close')">
    <p class="lf-small">{{ aisleLabel(item.aisle) }}</p>
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div class="hp-facts">
      <template v-if="!item.manual">
        <p>
          <span>O cardápio pede</span>
          <strong>{{ amountText(item.neededQuantity, item.unit) }}</strong>
        </p>
        <p>
          <span>Tem na despensa</span>
          <strong>{{
            item.pantryDeducted ? amountText(item.pantryDeducted, item.unit) : 'nada'
          }}</strong>
        </p>
      </template>
      <p>
        <span>Comprar</span><strong>{{ amountText(item.quantity, item.unit) }}</strong>
      </p>
      <p>
        <span>Para</span>
        <strong>{{ item.recipeTitles.join(', ') || 'você pôs à mão' }}</strong>
      </p>
    </div>
    <div class="lf-row">
      <button type="button" class="lf-go" @click="toggle">
        {{ item.checked ? 'Voltar à lista' : 'Está no carrinho' }}
      </button>
    </div>
    <button type="button" class="lf-plain is-danger" :disabled="busy" @click="drop">
      Tirar da lista
    </button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import '~/features/home/components/PhoneHousePages.css';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import type { ShoppingListItem } from '../market.types';
import { aisleLabel, amountText } from '../phoneMarket';

const props = defineProps<{
  item: ShoppingListItem;
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
}>();
const emit = defineEmits<{ close: [] }>();
const { busy, error, removeShoppingItem } = props.market;
error.value = null;

function toggle() {
  void props.marks.check(props.item.id, !props.item.checked);
  emit('close');
}
async function drop() {
  if (await props.marks.enqueue(() => removeShoppingItem(props.item.id))) emit('close');
}
</script>
