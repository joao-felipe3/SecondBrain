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

<style scoped>
.numbers {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.45rem;
  margin: 0;
}
.numbers div {
  padding: 0.45rem;
  border: 1px solid rgba(36, 16, 2, 0.22);
  border-radius: 8px;
  background: rgba(255, 249, 232, 0.72);
  text-align: center;
}
dt {
  color: #5c3a1e;
  font-size: 0.76rem;
}
dd {
  margin: 0;
  color: #8e1408;
  font-size: 1.05rem;
  font-weight: 700;
}
</style>
