<!--
  Dia de recuperação deliberada (Fase 15B, item 22): lembra que hoje é dia leve e oferece um atalho para as
  Quests de Recuperação (Fase 14), sem bloquear nenhuma tarefa.
-->
<template>
  <button v-if="active" type="button" :title="WHY" @click="open()">
    {{ text }} <u>{{ short ? 'Quest de Recuperação' : 'Fazer Quest de Recuperação' }}</u>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { CycleDayView } from '~/composables/useDayPlan';
import { useRecovery } from '~/composables/useRecovery';
import { recoveryDayNote, type LightDayView } from '~/composables/utils/effort';

const WHY =
  'Dia de recuperação deliberada do seu plano de ciclo: capacidade reduzida pela metade e missões pesadas fora das sugestões. Nada é bloqueado.';

const props = defineProps<{
  cycleDay?: CycleDayView | null;
  light?: LightDayView | null;
  /** No pergaminho da sala só cabe a frase curta; o motivo fica na dica. */
  short?: boolean;
}>();

const { open } = useRecovery();
const active = computed(() => !!props.cycleDay?.recoveryDay || props.light?.reason === 'recovery');
const text = computed(() => {
  const fromLight = recoveryDayNote(props.light, props.short);
  if (fromLight) return fromLight;
  return props.short ? 'Dia de recuperação.' : 'Dia de recuperação deliberada.';
});
</script>
