<!-- Tempo real dividido pelo previsto, por semana em que a tarefa terminou. O alvo fica em 1×; onde nada terminou, a linha para. -->
<template>
  <svg ref="svg" :height="HEIGHT" role="group" aria-label="Tempo real dividido pelo tempo previsto">
    <g v-for="tick in ticks" :key="tick">
      <line
        :x1="LEFT"
        :x2="width - RIGHT"
        :y1="y(tick)"
        :y2="y(tick)"
        style="stroke: var(--evo-line, #443b41)"
      />
      <text :x="LEFT - 6" :y="y(tick) + 4" text-anchor="end">{{ timesText(tick) }}</text>
    </g>
    <g class="target">
      <line :x1="LEFT" :x2="width - RIGHT" :y1="y(1)" :y2="y(1)" />
      <g :transform="`translate(${width - RIGHT + 11} ${y(1)})`">
        <circle r="10" fill="#e9dcc0" />
        <circle r="7" fill="#a8322a" />
        <circle r="4" fill="#e9dcc0" />
        <circle r="1.8" fill="#a8322a" />
      </g>
      <text :x="width - RIGHT" y="12" text-anchor="end">Alvo: o tempo previsto</text>
    </g>
    <path class="line" :d="line" />
    <g
      v-for="mark in marks"
      :key="mark.point.title"
      class="mark"
      tabindex="0"
      role="img"
      :aria-label="estimateTip(mark.point).replaceAll('\n', '. ')"
      v-on="tipOn(estimateTip(mark.point))"
    >
      <rect :x="mark.x - slot / 2" :y="TOP" :width="slot" :height="HEIGHT - TOP - BOTTOM" />
      <g :transform="`translate(${mark.x} ${mark.y})`">
        <path fill="#a5f0e6" stroke="#211c1f" stroke-width="2" d="M0-8L6.4 0L0 8L-6.4 0Z" />
        <path fill="#12a594" d="M0-6L4.9 0L0 6Z" />
      </g>
    </g>
    <text
      v-for="(point, i) in labels"
      :key="point.title"
      :x="x(i * every + first)"
      :y="HEIGHT - 6"
      text-anchor="middle"
    >
      {{ point.label }}
    </text>
  </svg>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useElementSize } from '@vueuse/core';
import { useChartTip } from '~/features/evolution/composables/useChartTip';
import {
  estimateTip,
  ratioTicks,
  timesText,
  type EstimatePoint,
} from '~/features/evolution/utils/tasks';

const props = defineProps<{ points: EstimatePoint[] }>();
const { tipOn } = useChartTip();

const HEIGHT = 210;
const TOP = 26;
const BOTTOM = 28;
const LEFT = 42;
const RIGHT = 24;

const svg = ref<SVGSVGElement | null>(null);
const size = useElementSize(svg);
const width = computed(() => size.width.value || 520);
const slot = computed(() => (width.value - LEFT - RIGHT) / props.points.length);
const x = (i: number) => LEFT + slot.value * (i + 0.5);
const ticks = computed(() => ratioTicks(Math.max(...props.points.map((p) => p.ratio ?? 0))));
const y = (ratio: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - ratio / ticks.value.at(-1)!);

const marks = computed(() =>
  props.points.flatMap((point, i) =>
    point.ratio === null ? [] : [{ i, point, x: x(i), y: y(point.ratio) }],
  ),
);
/** Só liga pontos vizinhos. */
const line = computed(() =>
  marks.value
    .map((mark, n) => `${marks.value[n - 1]?.i === mark.i - 1 ? 'L' : 'M'}${mark.x} ${mark.y}`)
    .join(''),
);

// as datas contam a partir da mais nova, que sempre aparece
const every = computed(() => Math.ceil(props.points.length / (width.value < 420 ? 4 : 6)));
const first = computed(() => (props.points.length - 1) % every.value);
const labels = computed(() => props.points.filter((_, i) => i % every.value === first.value));
</script>

<style scoped>
svg {
  display: block;
  overflow: visible;
  width: 100%;
}

svg text {
  fill: var(--evo-muted, #c9bfb6);
  font: 13px var(--font-guild-body);
}

.target line {
  stroke: var(--evo-muted, #c9bfb6);
  stroke-width: 1.5;
  stroke-dasharray: 6 4;
}

.line {
  fill: none;
  stroke: #12a594;
  stroke-width: 2;
  stroke-linejoin: round;
}

.mark rect {
  fill: transparent;
}

.mark:focus-visible {
  outline: 3px solid var(--evo-accent, #ffe19a);
}
</style>
