<!-- A aba Tarefas: previsão contra o tempo real, onde trava e o que funcionou. -->
<template>
  <EvolutionPanel
    title="Estou prevendo melhor?"
    :state="state"
    :finding="estimate?.finding"
    :unknown="estimate?.unknown"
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
    @retry="emit('retry')"
  >
    <template v-if="view">
      <SwordBars :rows="stuckRows(view)" amber />
      <p class="hint">Vem da conversa curta do “Encerrar o dia”, quando uma tarefa foge do plano.</p>
    </template>
  </EvolutionPanel>

  <EvolutionPanel
    class="wide"
    title="O que me ajuda a destravar?"
    :state="state"
    :finding="helped?.finding"
    :unknown="helped?.unknown"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <SwordBars :rows="helpedRows(view)" />
      <p class="hint">
        Conta o que você disse que ajudou, nessas conversas e na ajuda para começar uma tarefa adiada. O
        que você só quer tentar na próxima não entra.
      </p>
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
  helpedRows,
  stuckRows,
  timesText,
  type EvolutionTasksView,
} from '~/features/evolution/utils/tasks';

const props = defineProps<{ view: EvolutionTasksView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

const estimate = computed(() => props.view && estimateReading(props.view));
const points = computed(() => (props.view ? estimatePoints(props.view) : []));
const table = computed(() =>
  points.value.map(({ label, planned, actual, ratio }): [string, ...string[]] =>
    ratio === null ? [label, '–', '–', '–'] : [label, clock(planned), clock(actual), timesText(ratio)],
  ),
);
const stuck = computed(
  () =>
    props.view && answerReading(stuckRows(props.view), props.view.needs.minAnswers, 'O que mais trava'),
);
const helped = computed(
  () =>
    props.view &&
    answerReading(helpedRows(props.view), props.view.needs.minAnswers, 'O que mais ajudou'),
);
</script>

<style scoped>
.wide {
  grid-column: 1 / -1;
}

.hint {
  margin-top: 14px;
  color: #c9bfb6;
  font-size: 0.875rem;
}
</style>
