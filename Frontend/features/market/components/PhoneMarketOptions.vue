<!-- O que se muda de vez em quando na lista: para onde vai o que foi comprado e refazer a conta pelo cardápio. -->
<template>
  <PhoneAcademyBottom title="Opções da lista" @close="$emit('close')">
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <label class="lf-switch is-boxed to-pantry">
      <span>
        Guardar na despensa o que eu marcar
        <small class="lf-small">O que foi comprado já entra no estoque.</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        :checked="toPantry"
        @change="setToPantry(($event.target as HTMLInputElement).checked)"
      />
    </label>
    <button type="button" class="hp-line" :disabled="busy" @click="rebuild">
      <PhoneMarketMedal name="house" />
      <span>
        <strong>Refazer pelo cardápio</strong>
        <small>Soma as receitas e desconta a despensa. O que você pôs à mão fica.</small>
      </span>
      <i aria-hidden="true">›</i>
    </button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import '~/features/home/components/PhoneHousePages.css';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import PhoneMarketMedal from './PhoneMarketMedal.vue';

const props = defineProps<{
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
}>();
const emit = defineEmits<{ close: [] }>();
const { busy, error, regenerateShopping } = props.market;
const { toPantry, setToPantry, enqueue } = props.marks;
error.value = null;

async function rebuild() {
  if (await enqueue(regenerateShopping)) emit('close');
}
</script>

<style scoped>
.to-pantry {
  padding-block: 8px;
}
</style>
