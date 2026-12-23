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
      <details>
        <summary>Ver os números</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Semana de</th>
              <th scope="col">Missões</th>
              <th scope="col">Manutenção</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="point in points" :key="point.title">
              <th scope="row">{{ point.label }}</th>
              <td>{{ clock(point.quest) }}</td>
              <td>{{ clock(point.upkeep) }}</td>
              <td>{{ clock(point.quest + point.upkeep) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="points.length < view.weeks.length" class="note">
          Cada linha é a média por semana de um bloco de 4 semanas.
        </p>
      </details>
    </template>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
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

details {
  margin-top: 10px;
  font-size: 0.875rem;
}

summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  color: #c9bfb6;
  cursor: pointer;
  text-decoration: underline;
}

summary:focus-visible {
  outline: 3px solid #ffe19a;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

td,
th {
  padding: 5px 6px;
  border-bottom: 1px solid #443b41;
  font-weight: 400;
  text-align: right;
}

th:first-child {
  text-align: left;
}

.note {
  margin-top: 8px;
  color: #c9bfb6;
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
