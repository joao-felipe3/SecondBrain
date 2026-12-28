<!-- A aba Foco: o que atrapalha, em que horários, que duração funciona e o peso da energia. -->
<template>
  <EvolutionPanel
    title="O que mais atrapalha meu foco?"
    :state="state"
    :finding="trouble?.finding"
    @retry="emit('retry')"
  >
    <EvolutionSwitch v-model="source" class="switch" label="Fonte" :options="SOURCES" />
    <template v-if="trouble">
      <EvolutionUnknown v-if="trouble.unknown">{{ trouble.unknown }}</EvolutionUnknown>
      <SwordBars v-else-if="rows.length" :rows="rows" amber />
      <p class="hint">
        {{
          source === 'marks'
            ? 'Conta o que você anota no Bloco Maker e o motivo quando troca de tarefa no meio de uma sessão.'
            : 'Só conta as fontes de distração que o Guardião viu no computador, sem o celular.'
        }}
      </p>
    </template>
  </EvolutionPanel>

  <EvolutionPanel
    title="Em que horários?"
    :state="state"
    :finding="hours?.finding"
    @retry="emit('retry')"
  >
    <EvolutionSwitch v-model="heat" class="switch" label="Mostrar" :options="HEATS" />
    <template v-if="view && hours">
      <EvolutionUnknown v-if="hours.unknown">{{ hours.unknown }}</EvolutionUnknown>
      <HourGems v-else :rows="hoursRows(view.hours[heat])" :amber="heat === 'screens'">
        Quanto maior a gema, mais tempo.
        {{
          heat === 'screens'
            ? 'Só conta o que o Guardião viu no computador.'
            : 'Só conta o que o relógio mediu.'
        }}
      </HourGems>
    </template>
  </EvolutionPanel>

  <EvolutionPanel
    title="Que duração funciona para mim?"
    :state="state"
    :finding="length?.finding"
    :unknown="length?.unknown"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <LengthCandles :marks="lengthMarks(view)" />
      <p class="hint">
        Minutos escolhidos no relógio. Uma duração aparece com
        {{ view.needs.minSessionsPerLength }} sessões ou mais.
      </p>
    </template>
  </EvolutionPanel>

  <EvolutionPanel
    title="A energia do dia pesa?"
    :state="state"
    :finding="energy?.finding"
    :unknown="energy?.unknown"
    @retry="emit('retry')"
  >
    <template v-if="view">
      <SwordBars :rows="energyRows(view)" />
      <p class="hint">
        Usa a energia que você responde na Vigília. É uma contagem do que aconteceu, não uma prova da
        causa.
      </p>
    </template>
  </EvolutionPanel>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import EvolutionSwitch from '~/features/evolution/components/EvolutionSwitch.vue';
import EvolutionUnknown from '~/features/evolution/components/EvolutionUnknown.vue';
import HourGems from '~/features/evolution/components/HourGems.vue';
import LengthCandles from '~/features/evolution/components/LengthCandles.vue';
import SwordBars from '~/features/evolution/components/SwordBars.vue';
import type { LoadState } from '~/features/evolution/composables/useEvolution';
import {
  energyReading,
  energyRows,
  hoursReading,
  hoursRows,
  lengthMarks,
  lengthReading,
  screenReading,
  screenRows,
  troubleReading,
  troubleRows,
  type EvolutionFocusView,
} from '~/features/evolution/utils/focus';

const props = defineProps<{ view: EvolutionFocusView | null; state: LoadState }>();
const emit = defineEmits<{ retry: [] }>();

const SOURCES = [
  { value: 'marks', label: 'Interrupções' },
  { value: 'screens', label: 'Telas' },
] as const;
const HEATS = [
  { value: 'focus', label: 'Foco' },
  { value: 'screens', label: 'Distração' },
] as const;
const source = ref<'marks' | 'screens'>('marks');
const heat = ref<'focus' | 'screens'>('focus');

const trouble = computed(
  () => props.view && (source.value === 'marks' ? troubleReading : screenReading)(props.view),
);
const rows = computed(() =>
  props.view ? (source.value === 'marks' ? troubleRows : screenRows)(props.view) : [],
);
const hours = computed(() => props.view && hoursReading(props.view, heat.value));
const length = computed(() => props.view && lengthReading(props.view));
const energy = computed(() => props.view && energyReading(props.view));
</script>

<style scoped>
/* o respiro vale também quando ainda não há frase entre o título e o botão */
.switch {
  margin: 14px 0;
}

.hint {
  margin-top: 14px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}
</style>
