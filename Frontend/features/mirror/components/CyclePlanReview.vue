<template>
  <!-- o plano de algumas semanas dentro da revisão semanal; sem resposta do servidor, a revisão segue sem ele -->
  <section v-if="read" class="review" aria-label="Seu plano">
    <header class="head">
      <p class="name">{{ heading }}</p>
      <button type="button" class="open" @click="emit('open')">
        {{ cyclePlan ? 'Abrir o plano' : 'Montar um plano' }}
      </button>
    </header>
    <template v-if="cyclePlan">
      <p v-for="side in unlisted" :key="side.projectId" class="last">
        {{ sideName(side) }}: {{ progressText(side) }}
      </p>
      <CyclePlanNumbers :numbers="cyclePlan.over ? cyclePlan.total : cyclePlan.current" />
      <p v-if="lastWeek && !cyclePlan.over" class="last">
        Semana anterior do plano: {{ duration(lastWeek.minutes) }}.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { cyclePlan, loadCyclePlan, type PlanSide } from '~/composables/useCyclePlan';
import { duration } from '~/features/journal/utils/journal';
import CyclePlanNumbers from '~/features/mirror/components/CyclePlanNumbers.vue';
import { planLine, progressText, sideName } from '~/features/mirror/utils/cyclePlan';

/** `listed`: os projetos que a revisão já mostra embaixo, com a meta deles. */
const props = withDefaults(defineProps<{ listed?: string[] }>(), { listed: () => [] });
const emit = defineEmits<{ open: [] }>();
const read = ref(false);
const lastWeek = computed(() => cyclePlan.value?.history.at(-2) ?? null);
const heading = computed(() => {
  const plan = cyclePlan.value;
  if (!plan) return 'Quer dar prioridade a um projeto nas próximas semanas?';
  return plan.over ? planLine(plan) : `Seu plano: semana ${plan.week} de ${plan.weeks}`;
});
const unlisted = computed(() => {
  const plan = cyclePlan.value;
  if (!plan || plan.over) return [];
  return [plan.main, plan.support].filter(
    (side) => side && !props.listed.includes(side.projectId),
  ) as PlanSide[];
});

onMounted(async () => {
  read.value = await loadCyclePlan();
});
</script>

<style scoped>
.review {
  margin-bottom: 0.9rem;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0 1rem;
}
.name {
  margin: 0;
  font-size: 1.25rem;
}
/* os números do plano vêm da lousa da Evolução: aqui são tinta no papel, separados por um risco */
.review :deep(.numbers) {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0;
  margin: 0.35rem 0 0.45rem;
}
.review :deep(.numbers div) {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-end;
  padding: 0 0.3rem;
  border: 0;
  border-radius: 0;
  background: none;
}
.review :deep(.numbers div + div) {
  border-left: 1.5px solid rgba(63, 34, 10, 0.3);
}
.review :deep(.numbers dt) {
  color: #3f220a;
  font-size: 1rem;
}
.review :deep(.numbers dd) {
  color: #241002;
  font-size: 1.35rem;
  font-weight: 400;
  line-height: 1.2;
}
.last {
  margin: 0;
  color: #3f220a;
  font-size: 1.05rem;
}
.open {
  min-height: 2rem;
  padding: 0;
  border: 0;
  background: none;
  color: #6e1a0c;
  font: inherit;
  font-size: 1.15rem;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}
.open:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 2px;
}
html.is-phone .open {
  min-height: 44px;
  font-size: 0.94rem;
}
html.is-phone .name {
  font-size: 1rem;
  font-weight: 600;
}
html.is-phone .last,
html.is-phone .review :deep(.numbers dt) {
  font-size: 0.82rem;
}
html.is-phone .review :deep(.numbers dd) {
  font-size: 1.05rem;
  font-weight: 600;
}
</style>
