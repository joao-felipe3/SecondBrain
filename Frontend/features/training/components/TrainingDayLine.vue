<!--
  Treino do dia no Gabinete e no foco (Fase 19, item 29): por que cabe menos hoje e quando evitar foco profundo.
  Só avisa; nada é bloqueado.
-->
<template>
  <p v-if="text" role="status" :title="WHY">{{ text }}</p>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { TrainingDayView } from '~/composables/useDayPlan';
import { trainingDayText } from '../trainingDayText';

const WHY = 'O treino de hoje ocupa capacidade e Energia. Nada é bloqueado.';

const props = defineProps<{
  training?: TrainingDayView | null;
  /** Minuto do dia de agora; com ele, a linha do foco só aparece dentro da janela. */
  minute?: number | null;
}>();

const text = computed(() => trainingDayText(props.training, props.minute));
</script>

<style scoped>
p {
  margin: 0;
}
</style>
