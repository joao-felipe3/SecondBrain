<template>
  <dl class="numbers">
    <div>
      <dt>Dias com foco</dt>
      <dd>{{ numbers.activeDays }}</dd>
    </div>
    <div>
      <dt>Tempo</dt>
      <dd>{{ duration(numbers.minutes) }}</dd>
    </div>
    <div>
      <dt>Tarefas feitas</dt>
      <dd>{{ numbers.tasks }}</dd>
    </div>
    <div>
      <dt>Nota das sessões</dt>
      <dd>{{ numbers.quality ? String(numbers.quality.average).replace('.', ',') : 'sem nota' }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import type { CycleNumbers } from '~/composables/useCyclePlan';
import { duration } from '~/features/journal/utils/journal';

defineProps<{ numbers: CycleNumbers }>();
</script>

<style scoped src="./mirrorPanel.css"></style>
