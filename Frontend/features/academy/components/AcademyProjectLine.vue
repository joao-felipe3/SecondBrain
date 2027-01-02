<!-- O projeto da trilha numa frase: o prazo no ritmo de agora, o tempo solto e o que falta trazer do plano. -->
<template>
  <span class="project-line">
    <NuxtLink :to="`/projects?projectId=${info.project.id}`" class="project-line-link">{{
      info.project.name
    }}</NuxtLink
    >. {{ text }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { forecastSentence } from '~/features/projects/composables/usePace';
import { formatStudyDuration, type TrackProject } from '../academy.types';

const props = defineProps<{ info: TrackProject }>();

const text = computed(() => {
  const { connected, forecast, looseMinutes, pending } = props.info;
  if (!connected) {
    return 'Os módulos ainda não acompanham as tarefas: ligue na Visão Geral do projeto.';
  }
  return [
    forecast ? forecastSentence(forecast) : '',
    looseMinutes ? `${formatStudyDuration(looseMinutes)} registradas no projeto, sem módulo.` : '',
    pending === 1 ? 'Uma mudança do projeto ainda não está na trilha: confira na Visão Geral.' : '',
    pending > 1
      ? `${pending} mudanças do projeto ainda não estão na trilha: confira na Visão Geral.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
});
</script>

<style scoped>
.project-line-link {
  color: inherit;
  font-weight: 700;
  text-decoration: underline;
}
</style>
