<template>
  <!-- o plano de algumas semanas dentro da revisão semanal; sem resposta do servidor, a revisão segue sem ele -->
  <div v-if="read" class="review">
    <template v-if="cyclePlan">
      <strong>{{ planLine(cyclePlan) }}</strong>
      <span v-if="lastWeek && !cyclePlan.over" class="last">
        Semana anterior do plano: {{ duration(lastWeek.minutes) }}.
      </span>
      <CyclePlanNumbers :numbers="cyclePlan.over ? cyclePlan.total : cyclePlan.current" />
    </template>
    <span v-else>Quer dar prioridade a um projeto nas próximas semanas?</span>
    <button type="button" class="open" @click="emit('open')">
      {{ cyclePlan ? 'Abrir o plano' : 'Montar um plano' }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { cyclePlan, loadCyclePlan } from '~/composables/useCyclePlan';
import { duration } from '~/features/journal/utils/journal';
import CyclePlanNumbers from '~/features/mirror/components/CyclePlanNumbers.vue';
import { planLine } from '~/features/mirror/utils/cyclePlan';

const emit = defineEmits<{ open: [] }>();
const read = ref(false);
const lastWeek = computed(() => cyclePlan.value?.history.at(-2) ?? null);

onMounted(async () => {
  read.value = await loadCyclePlan();
});
</script>

<style scoped>
.review {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
  margin-bottom: 0.9rem;
}
.review :deep(.numbers) {
  align-self: stretch;
  grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
}
.last {
  color: #5c3a1e;
  font-size: 0.9em;
}
.open {
  min-height: 2rem;
  padding: 0;
  border: 0;
  background: none;
  color: #6e1a0c;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
.open:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 2px;
}
html.is-phone .open {
  min-height: 44px;
}
</style>
