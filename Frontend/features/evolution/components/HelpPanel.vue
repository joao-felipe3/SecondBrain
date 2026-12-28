<!-- "O que me ajuda a destravar?": o que a pessoa disse que ajudou e o placar da ajuda para começar. -->
<template>
  <EvolutionPanel
    title="O que me ajuda a destravar?"
    :state="state"
    :finding="reading?.finding"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <EvolutionUnknown v-if="reading?.unknown">{{ reading.unknown }}</EvolutionUnknown>
      <template v-else>
        <SwordBars :rows="rows" />
        <p class="hint">
          {{ PERIOD_TEXT[period] }}. Conta o que você disse que ajudou, nas conversas do “Encerrar o dia”
          e na ajuda para começar uma tarefa adiada. O que você só quer tentar na próxima não entra.
        </p>
      </template>
    </template>
    <StartScoreSection class="score" />
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import EvolutionUnknown from '~/features/evolution/components/EvolutionUnknown.vue';
import SwordBars from '~/features/evolution/components/SwordBars.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import type { EvolutionPeriod } from '~/features/evolution/utils/evolution';
import { answerReading, helpedRows, type EvolutionTasksView } from '~/features/evolution/utils/tasks';
import StartScoreSection from '~/features/mirror/components/StartScoreSection.vue';

const props = defineProps<{
  view: EvolutionTasksView | null;
  state: LoadState;
  period: EvolutionPeriod;
}>();
const emit = defineEmits<{ retry: [] }>();

/** Esta visão não tem a escolha do período: diz qual está valendo. */
const PERIOD_TEXT: Record<EvolutionPeriod, string> = {
  4: 'Últimas 4 semanas',
  12: 'Últimas 12 semanas',
  52: 'Último ano',
};
const rows = computed(() => (props.view ? helpedRows(props.view) : []));
const reading = computed(
  () => props.view && answerReading(rows.value, props.view.needs.minAnswers, 'O que mais ajudou'),
);
</script>

<style scoped>
.hint {
  margin-top: 14px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}

.score {
  margin-top: 18px;
}
</style>
