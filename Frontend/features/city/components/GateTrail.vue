<template>
  <!-- a trilha da região sobre o cenário dela: o herói no ponto alcançado, o resto ainda desconhecido -->
  <div class="trail" :style="{ backgroundImage: `url(${scene})` }" aria-hidden="true">
    <span
      v-for="(fly, i) in FLIES"
      :key="i"
      class="trail-fly"
      :style="{ left: `${fly[0]}%`, top: `${fly[1]}%`, animationDelay: `${i * -0.7}s` }"
    />
    <template v-if="tall">
      <span class="trail-tag is-end" :style="tagAt(stops[stops.length - 1]!, 20)">Chegada</span>
      <span v-if="done < length" class="trail-tag" :style="tagAt(here, -86)">
        Próximo: trecho {{ done + 1 }}
      </span>
    </template>
    <svg :viewBox="`0 0 ${box.width} ${box.height}`">
      <path class="trail-bed" :d="path" />
      <path class="trail-dash" :d="path" />
      <g
        v-for="stop in stops"
        :key="stop.step"
        class="trail-stop"
        :class="{ 'is-done': stop.step <= done, 'is-end': stop.step === length }"
      >
        <ellipse :cx="stop.x" :cy="stop.y + 3" :rx="radius + 1" :ry="radius * 0.6" class="shadow" />
        <circle :cx="stop.x" :cy="stop.y" :r="stop.step === length ? radius + 5 : radius" />
        <text v-if="stop.step === length" class="flag" :x="stop.x" :y="stop.y + 5">⚑</text>
        <text v-else-if="radius >= 7" :x="stop.x" :y="stop.y + 3.5">
          {{ stop.step <= done ? stop.step : '?' }}
        </text>
      </g>
      <ellipse class="trail-glow" :cx="here.x + 2" :cy="here.y + 2" rx="24" ry="9" />
      <!-- o primeiro quadro da folha de repouso do herói -->
      <svg :x="here.x - 34" :y="here.y - 62" width="68" height="68" viewBox="0 0 68 68">
        <foreignObject width="68" height="68">
          <span class="trail-hero" :style="{ backgroundImage: `url(${hero})` }" />
        </foreignObject>
      </svg>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  length: number;
  done: number;
  scene: string;
  hero: string;
  /** no computador o cartão é mais alto */
  tall: boolean;
}>();

const FLIES: [number, number][] = [
  [14, 24],
  [33, 16],
  [57, 30],
  [78, 20],
  [90, 46],
  [46, 58],
];

const box = computed(() => (props.tall ? { width: 440, height: 238 } : { width: 360, height: 100 }));

/** a entrada e um ponto por foco, subindo da esquerda para a direita em curvas */
const points = computed(() => {
  const { width, height } = box.value;
  const total = Math.max(1, props.length);
  return Array.from({ length: total + 1 }, (_, step) => ({
    step,
    x: 30 + ((width - 56) * step) / total,
    y: height - 26 - (((height - 62) * step) / total) * 0.55 + Math.sin(step * 1.15) * height * 0.13,
  }));
});

/** etiqueta em % da caixa, sem sair pelas bordas */
function tagAt(point: { x: number; y: number }, offset: number) {
  const { width, height } = box.value;
  return {
    left: `${Math.min(86, Math.max(14, (point.x / width) * 100))}%`,
    top: `${((point.y + offset) / height) * 100}%`,
  };
}

const radius = computed(() => Math.min(8, ((box.value.width - 56) / props.length) * 0.36));
const stops = computed(() => points.value.slice(1));
const here = computed(() => points.value[Math.min(props.done, props.length)] ?? points.value[0]!);
const path = computed(() =>
  points.value
    .map((point, i) => {
      const prev = points.value[i - 1];
      if (!prev) return `M${point.x} ${point.y}`;
      const middle = (prev.x + point.x) / 2;
      return `C${middle} ${prev.y} ${middle} ${point.y} ${point.x} ${point.y}`;
    })
    .join(' '),
);
</script>

<style scoped>
.trail {
  position: relative;
  background-position: center 62%;
  background-size: cover;
}

.trail::before {
  position: absolute;
  inset: 0;
  background: linear-gradient(rgb(11 15 30 / 35%), rgb(11 15 30 / 10%) 45%, rgb(20 13 10 / 80%));
  content: '';
}

.trail-tag {
  position: absolute;
  z-index: 2;
  padding: 2px 9px;
  border: 1.5px solid #ffd27a;
  border-radius: 6px;
  background: rgb(34 21 13 / 92%);
  color: #fff2d3;
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
  transform: translateX(-50%);
}

.trail-tag.is-end {
  background: #7a2418;
}

.trail > svg {
  position: relative;
  display: block;
  width: 100%;
  overflow: visible;
}

.trail-bed,
.trail-dash {
  fill: none;
  stroke-linecap: round;
}

.trail-bed {
  stroke: rgb(26 15 10 / 75%);
  stroke-width: 11;
}

.trail-dash {
  stroke: #ffd27a;
  stroke-width: 3;
  stroke-dasharray: 1 9;
}

.trail-stop .shadow {
  fill: rgb(0 0 0 / 45%);
}

.trail-stop circle {
  fill: #2a2036;
  stroke: #a9b4d6;
  stroke-width: 2;
}

.trail-stop text {
  fill: #cfd6ee;
  font-size: 9px;
  font-weight: 700;
  text-anchor: middle;
}

.trail-stop.is-done circle {
  fill: #c8963e;
  stroke: #ffe3a1;
}

.trail-stop.is-done text {
  fill: #2b190d;
}

.trail-stop.is-end circle {
  fill: #3a1410;
  stroke: #ffd27a;
  stroke-width: 2.5;
}

.trail-stop text.flag {
  fill: #ffd27a;
  font-size: 15px;
}

.trail-glow {
  fill: #ffca5c;
  opacity: 0.4;
}

.trail-hero {
  display: block;
  width: 68px;
  height: 68px;
  background-repeat: no-repeat;
  background-size: auto 100%;
  image-rendering: pixelated;
}

.trail-fly {
  position: absolute;
  z-index: 1;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #ffe27a;
  box-shadow: 0 0 8px 3px rgb(255 207 77 / 65%);
  animation: trail-fly 4.2s ease-in-out infinite;
}

@keyframes trail-fly {
  50% {
    opacity: 0.25;
    transform: translate(6px, -8px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .trail-fly {
    animation: none;
  }
}
</style>
