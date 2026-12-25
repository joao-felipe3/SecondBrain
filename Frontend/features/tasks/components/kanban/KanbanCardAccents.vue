<template>
  <!-- camada sobre a folha (160x200 antes da escala do cartão); não captura cliques -->
  <div class="card-accents" :class="`accents-${column}`" aria-hidden="true">
    <span v-if="accents.medal" class="accent-medal">
      <UiRibbonMedal color="green" size="sm" />
    </span>

    <span v-if="accents.stamp" class="accent-stamp">CUMPRIDO</span>

    <span
      v-if="flowHint"
      class="accent-flow"
      :class="`is-${flowHint.kind}`"
      :title="flowHint.suggestion"
    >
      {{ flowHint.shortLabel }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSuggestions } from '~/composables/useSuggestions';
import UiRibbonMedal from '~/components/ui/diegetic/UiRibbonMedal.vue';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import { getCardAccents, type AccentColumn } from '~/features/tasks/composables/cardAccents';
import { classifyTaskFlow } from '~/features/tasks/composables/useFlowHints';
import type { TaskLike } from '~/models/Task';

const { isOn } = useSuggestions();

const props = defineProps<{
  task: TaskLike;
  column: AccentColumn;
}>();

const accents = computed(() => getCardAccents(props.task, props.column));
const { helpOf } = useStartHelps();
// com o botão "Difícil começar?" na folha, a etiqueta seria um segundo aviso sobre a mesma coisa
const flowHint = computed(() =>
  props.column === 'done' || !isOn('task-flow') || helpOf(props.task)
    ? null
    : classifyTaskFlow(props.task),
);
</script>

<style scoped>
.card-accents {
  position: absolute;
  left: 0;
  top: 0;
  width: 160px;
  height: 200px;
  pointer-events: none;
  z-index: 420;
}

.card-accents > span {
  position: absolute;
  display: inline-flex;
}

/* canto inferior esquerdo; a medalha só aparece em Cumpridas */
.accent-medal {
  left: 8px;
  bottom: 6px;
}

/* carimbo de tinta vermelha, torto e meio gasto */
.accent-stamp {
  left: 50%;
  top: 46%;
  transform: translate(-50%, -50%) rotate(-16deg);
  padding: 2px 8px;
  border: 2.5px solid rgba(150, 22, 22, 0.78);
  border-radius: 4px;
  color: rgba(150, 22, 22, 0.82);
  font-family: var(--font-guild-title, 'Irish Grover', cursive);
  font-size: 19px;
  letter-spacing: 2px;
  line-height: 1.1;
  mix-blend-mode: multiply;
  /* tinta falhada */
  mask-image: radial-gradient(circle at 30% 40%, #000 55%, rgba(0, 0, 0, 0.55) 80%);
  -webkit-mask-image: radial-gradient(circle at 30% 40%, #000 55%, rgba(0, 0, 0, 0.55) 80%);
}

.accent-flow {
  top: 2px;
  right: 0;
  left: auto;
  bottom: auto;
  transform: rotate(5deg);
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.05em;
  line-height: 1.2;
  text-transform: uppercase;
  white-space: nowrap;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
}

.accent-flow.is-anxious {
  background: #8e1408;
  color: #fdf3dc;
  border: 1.5px solid #f0c97a;
}

.accent-flow.is-bored {
  background: #1f5c2e;
  color: #f2f7ec;
  border: 1.5px solid #9fd4a8;
}
</style>
