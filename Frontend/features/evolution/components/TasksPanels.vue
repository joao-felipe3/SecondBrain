<!-- A aba Tarefas: previsão contra o tempo real, e onde trava. -->
<template>
  <EvolutionPanel
    title="Estou prevendo melhor?"
    :state="state"
    :finding="estimate?.finding"
    :unknown="estimate?.unknown"
    :progress="view && progress(view.estimates.now.tasks, view.needs.minEstimates, 'tarefas')"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <EstimateLine :points="points" />
      <p class="hint">{{ closeText(view) }} Só entram missões com previsão e tempo registrado.</p>
      <NumbersTable
        :head="['Semana de', 'Previsto', 'Real', 'Real ÷ previsto']"
        :rows="table"
        :note="points.length < view.estimates.weeks.length ? 'Cada linha é um bloco de 4 semanas.' : ''"
      />
    </template>
  </EvolutionPanel>

  <EvolutionPanel
    title="Onde minhas tarefas travam?"
    :state="state"
    :finding="stuck?.finding"
    :unknown="stuck?.unknown"
    :progress="view && progress(answers, view.needs.minAnswers, 'respostas')"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <SwordBars :rows="stuckRows(view)" amber />
      <p class="hint">Vem da conversa curta do “Encerrar o dia”, quando uma tarefa foge do plano.</p>
    </template>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import EstimateLine from '~/features/evolution/components/EstimateLine.vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import NumbersTable from '~/features/evolution/components/NumbersTable.vue';
import SwordBars from '~/features/evolution/components/SwordBars.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import { clock } from '~/features/evolution/utils/evolution';
import {
  answerReading,
  closeText,
  estimatePoints,
  estimateReading,
  stuckRows,
  timesText,
  type EvolutionTasksView,
} from '~/features/evolution/utils/tasks';

const props = defineProps<{ view: EvolutionTasksView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

const estimate = computed(() => props.view && estimateReading(props.view));
const points = computed(() => (props.view ? estimatePoints(props.view) : []));
const table = computed(() =>
  points.value.map(({ label, planned, actual, ratio }) =>
    ratio === null ? [label, '–', '–', '–'] : [label, clock(planned), clock(actual), timesText(ratio)],
  ),
);
const answers = computed(() => (props.view?.stuck ?? []).reduce((sum, { count }) => sum + count, 0));
const progress = (have: number, need: number, label: string) => ({ have, need, label });
const stuck = computed(
  () =>
    props.view && answerReading(stuckRows(props.view), props.view.needs.minAnswers, 'O que mais trava'),
);
</script>

<style scoped>
.hint {
  margin-top: 14px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}
</style>
