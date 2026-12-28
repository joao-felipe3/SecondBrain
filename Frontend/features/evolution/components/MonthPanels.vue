<!-- "Mês": o que foi concluído, as horas por projeto e o mês anterior ao lado. Sem nota nem cobrança. -->
<template>
  <EvolutionPanel
    :title="view ? `Como foi ${monthName(view.month)}?` : 'Como foi o mês?'"
    :state="state"
    :finding="view ? monthFinding(view) : ''"
    :unknown="view && isEmptyMonth(view) ? 'Nada registrado neste mês.' : ''"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <dl class="figures">
        <div v-for="figure in figures" :key="figure.name">
          <dt>{{ figure.name }}</dt>
          <dd>{{ figure.now }}</dd>
          <dd v-if="figure.before !== null" class="before">antes: {{ figure.before }}</dd>
        </div>
      </dl>
      <p class="note">{{ comparedWith(view) || 'Ainda não há um mês anterior para comparar.' }}</p>
    </template>
  </EvolutionPanel>

  <template v-if="view && state === 'ready' && !isEmptyMonth(view)">
    <EvolutionPanel v-if="rows.length" title="Onde ficaram as horas?" state="ready">
      <SwordBars :rows="rows" />
    </EvolutionPanel>
    <EvolutionPanel v-if="byArea.length" title="Como foi cada área da vida?" state="ready">
      <SwordBars :rows="byArea" />
    </EvolutionPanel>
    <EvolutionPanel v-if="finished.length" title="O que ficou pronto?" state="ready">
      <div v-for="project in finished" :key="project.id ?? 'none'" class="project">
        <h3>
          {{ project.name ?? 'Sem projeto' }} <span>{{ project.done.length }}</span>
        </h3>
        <ul>
          <li v-for="(name, i) in project.done.slice(0, SHOWN)" :key="i">{{ name }}</li>
        </ul>
        <details v-if="project.done.length > SHOWN">
          <summary>Mais {{ project.done.length - SHOWN }}</summary>
          <ul>
            <li v-for="(name, i) in project.done.slice(SHOWN)" :key="i">{{ name }}</li>
          </ul>
        </details>
      </div>
    </EvolutionPanel>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import SwordBars from '~/features/evolution/components/SwordBars.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import { clock } from '~/features/evolution/utils/evolution';
import {
  areaRows,
  comparedWith,
  isEmptyMonth,
  monthFinding,
  monthName,
  monthRows,
  type EvolutionMonthView,
  type MonthTotals,
} from '~/features/evolution/utils/month';

const props = defineProps<{ view: EvolutionMonthView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

/** Quantas concluídas de cada projeto aparecem antes do "Mais". */
const SHOWN = 6;

const rows = computed(() => (props.view ? monthRows(props.view) : []));
const byArea = computed(() => (props.view ? areaRows(props.view) : []));
const finished = computed(() =>
  (props.view?.projects ?? [])
    .filter(({ done }) => done.length)
    .sort((a, b) => b.done.length - a.done.length),
);
const figures = computed(() => {
  const { now, before } = props.view!;
  const figure = (name: string, text: (totals: MonthTotals) => string) => ({
    name,
    now: text(now),
    before: before && text(before),
  });
  return [
    figure('Horas', (t) => clock(t.minutes)),
    figure('Missões', (t) => String(t.tasks)),
    figure('Rotina', (t) => String(t.routine)),
  ];
});
</script>

<style scoped>
.figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.figures dt,
.figures .before,
.note {
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
  line-height: 1.35;
}

.figures dd {
  margin: 0;
  font-size: 1.4rem;
  font-weight: 600;
  line-height: 1.15;
}

.figures .before {
  font-weight: 400;
}

.note {
  margin-top: 12px;
}

.project + .project {
  margin-top: 14px;
}

h3 {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--evo-heading, #f6e3b8);
  font-size: 1rem;
  font-weight: 600;
  break-after: avoid;
}

ul {
  margin: 4px 0 0;
  padding-left: 1.2em;
  list-style: disc;
}

li {
  overflow-wrap: anywhere;
}

summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  text-decoration: underline;
  cursor: pointer;
}
</style>
