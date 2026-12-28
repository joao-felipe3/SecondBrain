<!-- "Quanto tempo estou dedicando?": o gráfico por semana e três números ao lado do período anterior. -->
<template>
  <EvolutionPanel
    title="Quanto tempo estou dedicando?"
    :state="state"
    :finding="finding"
    :unknown="
      view && !view.weeks.length
        ? 'O gráfico aparece depois da primeira semana inteira, de segunda a domingo, com tempo registrado.'
        : ''
    "
    @retry="emit('retry')"
  >
    <template v-if="$slots.head" #head><slot name="head" /></template>
    <template v-if="view">
      <div v-if="hero" class="hero">
        <b>{{ hero.average }}</b>
        <span>por semana, em média, até {{ hero.until }}</span>
      </div>
      <div class="body">
        <TimeCrystals :points="points" :usual="view.usual" />
        <dl class="figures">
          <div v-for="(figure, i) in figures" :key="figure.name">
            <dd v-if="isPhone" class="medal" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path :d="FIGURE_ICONS[i]" /></svg>
            </dd>
            <dt>{{ isPhone && i === 2 ? 'Dias/semana' : figure.name }}</dt>
            <dd>{{ figure.now }}</dd>
            <!-- no celular, "ainda sem comparação" três vezes só ocupa espaço -->
            <dd v-if="!isPhone || figure.before !== null" class="before">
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
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import NumbersTable from '~/features/evolution/components/NumbersTable.vue';
import TimeCrystals from '~/features/evolution/components/TimeCrystals.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import {
  clock,
  decimal,
  longDay,
  timeFinding,
  timePoints,
  type EvolutionTimeView,
  type EvolutionTotals,
} from '~/features/evolution/utils/evolution';

const props = defineProps<{ view: EvolutionTimeView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

const { isPhone } = usePhoneLayout();
const FIGURE_ICONS = [
  'M12 4a8 8 0 1 0 .1 0M12 8v4l3 2',
  'M5 12l4 4 10-10',
  'M5 6h14v13H5zM5 10h14M9 3v5M15 3v5',
];

/** No celular a média vira o número grande, e a frase só fica quando há com o que comparar. */
const hero = computed(() => {
  const view = props.view;
  if (!isPhone.value || !view?.weeks.length) return null;
  return { average: clock(view.now.minutes / view.weeks.length), until: longDay(view.until) };
});
const finding = computed(() => {
  const view = props.view;
  if (!view?.weeks.length || (hero.value && !view.before)) return '';
  return timeFinding(view);
});

const points = computed(() => timePoints(props.view?.weeks ?? []));
const table = computed(() =>
  points.value.map(({ label, quest, upkeep }) => [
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
  gap: 14px;
}

.figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.figures dt,
.figures .before {
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.82rem;
  font-weight: 400;
  line-height: 1.35;
}

.figures dd {
  margin: 0;
  font-size: 1.4rem;
  font-weight: 600;
  line-height: 1.15;
}

html.is-phone .hero {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 6px 10px;
  text-align: center;
}

/* arabescos dos dois lados do número */
html.is-phone .hero::before,
html.is-phone .hero::after {
  content: '';
  grid-row: 1;
  height: 34px;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='34'%3E%3Cg fill='none' stroke='%239a6a24' stroke-width='1.4' stroke-linecap='round'%3E%3Cpath d='M2 17H52Q62 17 62 9q-7 0-6 6M30 22H52Q62 22 64 28q-7 1-7-5'/%3E%3Cpath d='M72 12l5 5-5 5-5-5z' fill='%239a6a24'/%3E%3C/g%3E%3C/svg%3E")
    right center no-repeat;
}

html.is-phone .hero::after {
  grid-column: 3;
  transform: scaleX(-1);
}

.hero b {
  grid-area: 1 / 2;
  color: var(--evo-heading);
  font: 400 2.7rem/1.05 var(--font-guild-title);
}

.hero span {
  grid-column: 1 / -1;
  justify-self: center;
  padding: 5px 24px;
  background: linear-gradient(#8b2e1f, #6a1f14);
  clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 50%, 100% 100%, 0 100%, 10px 50%);
  color: #fbeac4;
  font-size: 0.76rem;
  font-weight: 600;
}

html.is-phone .figures {
  gap: 0;
  padding: 10px 0;
  border-block: 1px solid var(--evo-line);
  text-align: center;
}

html.is-phone .figures > div {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

html.is-phone .figures > div + div {
  border-left: 1px solid var(--evo-line);
}

html.is-phone .figures dd {
  font: 400 1.55rem var(--font-guild-title);
}

html.is-phone .figures dd.before {
  font: 400 0.76rem var(--font-guild-body);
}

/* a medalha vem antes do nome */
html.is-phone .figures .medal {
  order: -1;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 30%, #fbe2a6, #c08a34);
  box-shadow:
    inset 0 0 0 2px #f6dda0,
    inset 0 0 0 3px #8a5a18,
    0 2px 4px rgba(0, 0, 0, 0.33);
}

.medal svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: #3a1e08;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
