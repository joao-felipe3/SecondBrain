<!--
  Uma janela livre do dia no celular. Vazia, é um espaço de uma linha; com missões, vira uma folha com a barra do tempo.
  Com uma missão escolhida, as janelas onde ela cabe acendem.
-->
<template>
  <div
    class="window"
    :class="{
      'ph-paper has-quests': chips.length,
      'is-rest': !takes,
      'is-target': isTarget,
    }"
  >
    <button
      type="button"
      class="window-head"
      :disabled="selected === null || !takes"
      @click="$emit('pick')"
    >
      <template v-if="!takes">
        <span>{{ minutesText(window.minutes) }} · respiro</span>
      </template>
      <template v-else-if="chips.length">
        <strong>até {{ clock(window.end) }}</strong>
        <span>{{ minutesText(usedShown) || '0 min' }} de {{ minutesText(window.minutes) }}</span>
      </template>
      <template v-else>
        <strong>{{ isTarget ? 'Colocar aqui' : 'Livre' }} · {{ minutesText(window.minutes) }}</strong>
        <span>até {{ clock(window.end) }}{{ window.fit === 'manager' ? ' · curta' : '' }}</span>
      </template>
    </button>
    <div v-if="takes && chips.length" class="window-meter" aria-hidden="true">
      <span class="window-meter-fill" :class="meterClass" :style="{ width: `${fill}%` }" />
    </div>
    <ol v-day-sortable="sortable" class="queue" :data-zone="index">
      <li
        v-for="(chip, k) in chips"
        :key="chip.id"
        class="placed"
        :class="{ 'is-selected': selected === chip.id }"
        :data-chip="chip.id"
      >
        <button
          type="button"
          class="placed-name"
          :aria-pressed="selected === chip.id"
          @click="$emit('select', chip.id)"
        >
          {{ chip.name }}
        </button>
        <button
          v-if="chips.length > 1"
          type="button"
          class="tool"
          :disabled="k === 0"
          :aria-label="`Fazer ${chip.name} antes`"
          @click="$emit('move', chip.id, k - 1)"
        >
          ↑
        </button>
        <button
          v-if="chips.length > 1"
          type="button"
          class="tool"
          :disabled="k === chips.length - 1"
          :aria-label="`Fazer ${chip.name} depois`"
          @click="$emit('move', chip.id, k + 1)"
        >
          ↓
        </button>
        <button
          type="button"
          class="tool"
          :aria-label="`Tirar ${chip.name} da janela`"
          @click="$emit('remove', chip.id)"
        >
          ✕
        </button>
      </li>
    </ol>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  MISSION_WINDOW_MINUTES,
  clock,
  roomOf,
  type DayChip,
  type DayWindow,
} from '~/composables/utils/dayAllocation';
import { canEnter } from '~/composables/utils/dayMoves';
import { vDaySortable, type DaySortableOptions } from '~/features/day/composables/vDaySortable';
import { minutesText } from '~/features/tasks/composables/taskRow';

const props = defineProps<{
  window: DayWindow;
  index: number;
  chips: DayChip[];
  used: number;
  /** A missão que está na mão, esperando um lugar. */
  pending: DayChip | null;
  selected: string | null;
  sortable: DaySortableOptions;
  /** Já acabou: não acende como destino. */
  past?: boolean;
}>();
defineEmits<{
  (e: 'pick'): void;
  (e: 'select' | 'remove', chipId: string): void;
  (e: 'move', chipId: string, position: number): void;
}>();

/** A janela menor que um pomodoro é um respiro: aparece, mas não recebe missão. */
const takes = computed(() => props.window.minutes >= MISSION_WINDOW_MINUTES);
const isTarget = computed(
  () => !props.past && !!props.pending && takes.value && canEnter(props.window, props.pending),
);
/** Um pomodoro numa janela de 26 min a enche: nada de "30 min de 26 min". */
const usedShown = computed(() =>
  props.used <= roomOf(props.window.minutes) ? Math.min(props.used, props.window.minutes) : props.used,
);
const ratio = computed(() => (props.window.minutes > 0 ? usedShown.value / props.window.minutes : 0));
const fill = computed(() => Math.min(100, Math.round(ratio.value * 100)));
const meterClass = computed(() => {
  if (ratio.value > 1) return 'is-over';
  return ratio.value >= 0.8 ? 'is-tight' : '';
});
</script>

<style scoped>
.window.has-quests {
  padding: 2px 10px 10px;
}

.window-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px 10px;
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: 0 2px;
  color: inherit;
  font-size: 0.92rem;
  text-align: left;
}

.window-head > span {
  font-size: 0.83rem;
  opacity: 0.85;
}

/* sem missão: um espaço marcado na madeira, à espera */
.window:not(.has-quests) .window-head {
  min-height: 48px;
  padding: 0 12px;
  border: 1.5px dashed rgba(255, 217, 138, 0.42);
  border-radius: 8px;
  background: rgba(255, 232, 190, 0.05);
  color: #ffe9bd;
}

.window.is-rest .window-head {
  min-height: 32px;
  border: 0;
  background: none;
  color: #c9ae82;
}

.window.is-target:not(.has-quests) .window-head {
  border: 2px solid #ffd98a;
  background: rgba(255, 201, 110, 0.22);
  box-shadow: 0 0 12px rgba(255, 190, 90, 0.35);
}

.window.is-target.has-quests {
  outline: 3px solid #ffd98a;
}

.window-meter {
  height: 6px;
  margin: 0 0 8px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(110, 74, 38, 0.2);
}

.window-meter-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #287f4f, #4cae77);
  transition: width 0.2s ease;
}

.window-meter-fill.is-tight {
  background: linear-gradient(90deg, #b87a1c, #dca038);
}

.window-meter-fill.is-over {
  background: linear-gradient(90deg, #962216, #cf4638);
}

.queue {
  display: grid;
  gap: 6px;
  min-height: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.placed {
  display: flex;
  align-items: center;
  padding-left: 10px;
  border: 1px solid #b08a52;
  border-radius: 6px;
  background: #dfc088;
  color: #2d1a0c;
}

.placed.is-selected {
  outline: 2px solid #6b1a10;
}

.placed-name {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 6px 0;
  color: inherit;
  font-size: 0.9rem;
  text-align: left;
  overflow-wrap: anywhere;
}

.tool {
  flex: none;
  width: 40px;
  min-height: 44px;
  color: #3b220f;
  font-size: 1rem;
}

.tool:disabled {
  opacity: 0.3;
}

.drag-ghost {
  opacity: 0.5;
}
</style>
