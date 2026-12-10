<template>
  <!-- relógio de bolso pendurado num prego: a hora de verdade e, no aro, o que vem nas próximas 12 horas -->
  <button type="button" class="dial" :aria-label="summary" :title="summary" @click="$emit('open')">
    <svg viewBox="0 -14 100 114" aria-hidden="true">
      <defs>
        <radialGradient id="dial-brass" cx="35%" cy="28%" r="80%">
          <stop offset="0" stop-color="#ffe7a6" />
          <stop offset="0.45" stop-color="#c8903a" />
          <stop offset="1" stop-color="#5c3312" />
        </radialGradient>
        <radialGradient id="dial-face" cx="42%" cy="36%" r="70%">
          <stop offset="0" stop-color="#fff6da" />
          <stop offset="1" stop-color="#e3bd7c" />
        </radialGradient>
      </defs>

      <!-- sombra no papel, argola e coroa -->
      <circle cx="52" cy="53" r="48" fill="rgba(40, 18, 4, 0.35)" />
      <circle cx="50" cy="-7" r="6" fill="none" stroke="url(#dial-brass)" stroke-width="3" />
      <rect x="45.5" y="-2" width="9" height="7" rx="1.5" fill="url(#dial-brass)" class="edge" />

      <circle cx="50" cy="50" r="47.5" fill="url(#dial-brass)" class="edge" />
      <circle cx="50" cy="50" r="41.5" fill="url(#dial-face)" class="edge" />

      <path v-for="f in fixedArcs" :key="`f-${f.key}`" class="busy" :d="f.d" />
      <path v-for="w in windowArcs" :key="`w-${w.key}`" class="free" :d="w.d" />

      <line v-for="t in ticks" :key="t.angle" class="tick" v-bind="t.line" />
      <text v-for="n in numerals" :key="n.text" class="numeral" :x="n.x" :y="n.y">{{ n.text }}</text>

      <path
        class="hand"
        d="M50 30 L53 44 L51.6 54 L48.4 54 L47 44 Z"
        :transform="turn(hourAngle(minute))"
      />
      <path
        class="hand"
        d="M50 17 L51.7 45 L50.9 57 L49.1 57 L48.3 45 Z"
        :transform="turn(minuteAngle(minute))"
      />
      <circle cx="50" cy="50" r="3.6" fill="url(#dial-brass)" class="edge" />
    </svg>
    <span class="line"
      ><b>{{ shortHours(left) }}</b> livres hoje</span
    >
    <span v-if="focused" class="line is-done"
      ><b>{{ shortHours(focused) }}</b> de foco</span
    >
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { clock } from '~/composables/utils/dayAllocation';
import {
  aheadArc,
  dialPoint,
  freeLeft,
  hourAngle,
  minuteAngle,
  shortHours,
} from '~/composables/utils/dayDial';
import { doneMinutes, type DoneBlock } from '~/composables/utils/dayDone';
import type { DayBudgetView } from '~/features/day/composables/useDay';

const props = defineProps<{ budget: DayBudgetView; done: DoneBlock[]; minute: number }>();
defineEmits<{ (e: 'open'): void }>();

const arcs = (list: Array<{ start: number; end: number }>) =>
  list.map((item) => ({ key: item.start, d: aheadArc(item.start, item.end, props.minute, 38) }));
const windowArcs = computed(() => arcs(props.budget.windows));
const fixedArcs = computed(() => arcs(props.budget.fixed));

const ticks = Array.from({ length: 12 }, (_, i) => {
  const angle = i * 30;
  const a = dialPoint(angle, 34.5);
  const b = dialPoint(angle, i % 3 ? 32 : 33.5);
  return { angle, line: { x1: a.x, y1: a.y, x2: b.x, y2: b.y } };
});
const numerals = ['XII', 'III', 'VI', 'IX'].map((text, i) => ({ text, ...dialPoint(i * 90, 26) }));
const turn = (angle: number) => `rotate(${angle} 50 50)`;

const left = computed(() => freeLeft(props.budget.windows, props.minute));
const focused = computed(() => doneMinutes(props.done));
const summary = computed(
  () =>
    `São ${clock(props.minute)}. ${shortHours(left.value)} livres hoje. No aro, em dourado, o tempo livre das próximas horas. Abrir o dia inteiro.`,
);
</script>

<style scoped>
.dial {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25cqw;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: #35190a;
  font: inherit;
  cursor: pointer;
}
svg {
  width: 100%;
  flex: 0 1 auto;
  min-height: 0;
  margin-bottom: 0.3cqw;
}
.edge {
  stroke: #3a1c08;
  stroke-width: 0.9;
}
.free,
.busy {
  fill: none;
  stroke-width: 4.5;
}
.free {
  stroke: #e0982a;
}
.busy {
  stroke: #8a5f45;
  opacity: 0.75;
}
.tick {
  stroke: #4a2a0c;
  stroke-width: 1.2;
}
.numeral {
  fill: #3a1c08;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 9px;
  text-anchor: middle;
  dominant-baseline: central;
}
.hand {
  fill: #3a1c08;
  stroke: #f8e3b4;
  stroke-width: 0.5;
}
.line {
  font-size: max(9px, 0.66cqw);
  line-height: 1.2;
  text-align: center;
}
.is-done {
  color: #2f6322;
}
</style>
