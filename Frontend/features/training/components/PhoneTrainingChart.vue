<!-- A linha de um exercício, treino a treino. O recorde fica dourado, e tocar num ponto mostra o valor dele. -->
<template>
  <figure class="chart">
    <svg :viewBox="`0 0 ${W} ${height}`" aria-hidden="true">
      <template v-for="mark in scale.lines" :key="mark">
        <path :d="`M30 ${y(mark)}H${W - 6}`" class="rule" />
        <text x="24" :y="y(mark) + 3.5" text-anchor="end">{{ number(mark) }}</text>
      </template>
      <path v-if="points.length > 1" :d="`${line}L${x(last)} ${floor}H${x(0)}z`" class="under" />
      <path v-if="points.length > 1" :d="line" class="line" />
      <g v-for="(point, i) in points" :key="i">
        <circle
          :cx="x(i)"
          :cy="y(point.value)"
          :r="i === shown ? 6 : 4.2"
          :class="{ best: i === best }"
        />
        <text :x="x(i)" :y="height - 4" text-anchor="middle">{{ formatShortDate(point.date) }}</text>
        <rect
          class="touch"
          :x="x(i) - gap / 2"
          y="0"
          :width="gap"
          :height="height"
          @click="touched = i"
        />
      </g>
      <text
        class="value"
        :x="Math.min(W - 8, Math.max(x(shown), 30 + label.length * 3.4))"
        :y="y(points[shown]!.value) - 11"
        :text-anchor="shown === last && last > 0 ? 'end' : 'middle'"
      >
        {{ label }}
      </text>
    </svg>
    <figcaption class="academy-sr">
      {{ points.map((p) => `${formatShortDate(p.date)}: ${number(p.value)} ${unit}`).join('; ') }}
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import { chartScale } from '../phoneTrainingPages';

const props = defineProps<{ points: Array<{ date: string; value: number }>; unit: string }>();

const W = 330;
/** num celular baixo o gráfico encolhe, para a página caber com pouca rolagem */
const height = window.innerHeight < 780 ? 112 : 168;
const floor = height - 20;

const number = (n: number) => n.toLocaleString('pt-BR');
const last = computed(() => props.points.length - 1);
const gap = computed(() => (W - 74) / Math.max(1, last.value));
const scale = computed(() => chartScale(props.points.map((p) => p.value)));
const x = (i: number) => (last.value ? 46 + i * gap.value : W / 2);
const y = (value: number) => {
  const { low, high } = scale.value;
  return floor - ((value - low) / (high - low)) * (floor - 26);
};
const line = computed(() =>
  props.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(''),
);

/** o recorde: a maior marca e, entre iguais, a mais nova */
const best = computed(() => {
  const top = Math.max(...props.points.map((p) => p.value));
  return props.points.findLastIndex((p) => p.value === top);
});
const touched = ref<number | null>(null);
const shown = computed(() => touched.value ?? best.value);
const label = computed(
  () =>
    `${number(props.points[shown.value]!.value)} ${props.unit}${shown.value === best.value ? ', recorde' : ''}`,
);
</script>

<style scoped>
.chart {
  margin: 0;
  padding: 6px 4px 0;
}

svg {
  display: block;
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
}

text {
  fill: #6d4c2c;
  font: 400 10.5px var(--font-guild-body);
}

.value {
  fill: #3a2412;
  font-size: 12.5px;
  font-weight: 700;
}

.rule {
  stroke: #c9a46a;
  stroke-opacity: 0.55;
}

.under {
  fill: #a3332218;
}

.line {
  fill: none;
  stroke: #a33322;
  stroke-width: 2.2;
  stroke-linejoin: round;
}

circle {
  fill: #a33322;
  stroke: #fffaf0;
  stroke-width: 2;
}

circle.best {
  fill: #e0a13c;
}

.touch {
  fill: transparent;
}
</style>
