<!--
  Dívida de manutenção (Fase 9, item 27): diz quantas missões pesadas saíram das sugestões de hoje e as traz de volta
  com um toque. A escolha vale até amanhã, e abrir ou começar uma missão pesada nunca depende dela.
-->
<template>
  <button v-if="note && !asked" type="button" :title="WHY" :disabled="busy" @click="show">
    {{ note }} <u>{{ short ? 'Mostrar' : 'Mostrar mesmo assim' }}</u>
  </button>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useDurability } from '~/composables/useDurability';
import { notify } from '~/composables/ui/useNotice';
import { debtNote, type LightDayView } from '~/composables/utils/effort';

const WHY =
  'Dívida de manutenção: a sua Durabilidade está baixa há alguns dias, então as sugestões dão lugar à manutenção. As que vencem hoje continuam aqui, e você pode começar qualquer uma.';

const props = defineProps<{
  light: LightDayView | null | undefined;
  /** No pergaminho da sala só cabe a frase curta; o motivo fica na dica. */
  short?: boolean;
}>();
const { busy, showHeavy } = useDurability();
const note = computed(() => debtNote(props.light, props.short));

/** Some na hora; o plano novo chega logo depois. */
const asked = ref(false);
watch(
  () => props.light?.reason,
  () => (asked.value = false),
);
async function show() {
  try {
    await showHeavy();
    asked.value = true;
  } catch {
    notify('Não foi possível mostrar as missões pesadas agora.', 'error');
  }
}
</script>
