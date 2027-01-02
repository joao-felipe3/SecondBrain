<!-- Registrar um alimento fora do cardápio: buscar na tabela, pelo código de barras ou escrevendo a refeição. -->
<template>
  <PhoneAcademyBottom title="Registrar alimento" @close="$emit('close')">
    <PhoneAcademySeg v-model="mode" :options="MODES" label="Como registrar" />
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <p v-else-if="notice" class="lf-notice" role="status">{{ notice }}</p>

    <PhoneFoodSearch v-if="mode === 'search'" :intake="intake" :numberless="numberless" />
    <PhoneFoodBarcode v-else-if="mode === 'code'" :intake="intake" :numberless="numberless" />
    <PhoneFoodWrite v-else :intake="intake" :numberless="numberless" @done="$emit('close')" />
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import PhoneFoodBarcode from './PhoneFoodBarcode.vue';
import PhoneFoodSearch from './PhoneFoodSearch.vue';
import PhoneFoodWrite from './PhoneFoodWrite.vue';

const props = defineProps<{ intake: ReturnType<typeof useNutritionIntake>; numberless: boolean }>();
defineEmits<{ close: [] }>();
const { busy, notice, error, barcodeResult, clearParsedDraft } = props.intake;

const MODES = [
  { id: 'search', label: 'Buscar' },
  { id: 'code', label: 'Código' },
  { id: 'write', label: 'Escrever' },
] as const;
const mode = ref<(typeof MODES)[number]['id']>('search');
watch(
  mode,
  () => {
    notice.value = null;
    error.value = null;
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  clearParsedDraft();
  barcodeResult.value = null;
});
</script>
