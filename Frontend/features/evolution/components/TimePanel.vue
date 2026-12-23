<!-- "Quanto tempo estou dedicando?": o gráfico por semana e três números ao lado do período anterior. -->
<template>
  <EvolutionPanel
    title="Quanto tempo estou dedicando?"
    :state="state"
    :finding="view?.weeks.length ? timeFinding(view) : ''"
    :unknown="
      view && !view.weeks.length
        ? 'O gráfico aparece depois da primeira semana inteira, de segunda a domingo, com tempo registrado.'
        : ''
    "
    @retry="emit('retry')"
  >
    <template v-if="view">
      <div class="body">
        <TimeCrystals :points="points" :usual="view.usual" />
        <dl class="figures">
          <div v-for="figure in figures" :key="figure.name">
            <dt>{{ figure.name }}</dt>
            <dd>{{ figure.now }}</dd>
            <dd class="before">
              {{ figure.before === null ? 'ainda sem comparação' : `antes: ${figure.before}` }}
            </dd>
          </div>
        </dl>
      </div>
      <NumbersTable
        :head="['Semana de', 'Missões', 'Manutenção', 'Total']"
        :rows="table"
        :note="
          points.length < view.weeks.length
            ? 'Cada linha é a média por semana de um bloco de 4 semanas.'
            : ''
        "
      />
    </template>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import NumbersTable from '~/features/evolution/components/NumbersTable.vue';
import TimeCrystals from '~/features/evolution/components/TimeCrystals.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import {
  clock,
  decimal,
  timeFinding,
  timePoints,
  type EvolutionTimeView,
  type EvolutionTotals,
} from '~/features/evolution/utils/evolution';

const props = defineProps<{ view: EvolutionTimeView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

const points = computed(() => timePoints(props.view?.weeks ?? []));
const table = computed(() =>
  points.value.map(({ label, quest, upkeep }): [string, ...string[]] => [
    label,
    clock(quest),
    clock(upkeep),
    clock(quest + upkeep),
  ]),
);
const figures = computed(() => {
  const { now, before } = props.view!;
  const figure = (name: string, text: (totals: EvolutionTotals) => string) => ({
    name,
    now: text(now),
    before: before && text(before),
  });
  return [
    figure('Horas no total', (t) => clock(t.minutes)),
    figure('Tarefas feitas', (t) => String(t.tasks)),
    figure('Dias por semana', (t) => decimal(t.activeDays)),
  ];
});
</script>

<style scoped>
.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 230px;
  gap: 24px;
}

.figures {
  display: grid;
  gap: 14px;
  align-content: center;
}

.figures dt,
.figures .before {
  color: #c9bfb6;
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.35;
}

.figures dd {
  margin: 0;
  font-size: 1.88rem;
  font-weight: 600;
  line-height: 1.15;
}

html.is-phone .body {
  grid-template-columns: minmax(0, 1fr);
}

html.is-phone .figures {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

html.is-phone .figures dd {
  font-size: 1.4rem;
}

html.is-phone .figures dt,
html.is-phone .figures .before {
  font-size: 0.82rem;
}
</style>
