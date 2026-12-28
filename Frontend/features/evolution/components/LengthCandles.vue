<!-- Quantas sessões de cada duração chegaram ao fim: a altura da vela é a porcentagem. -->
<template>
  <svg ref="svg" :height="HEIGHT" role="group" aria-label="Sessões que chegaram ao fim, por duração">
    <g v-for="tick in [0, 50, 100]" :key="tick">
      <line
        :x1="LEFT"
        :x2="width"
        :y1="y(tick)"
        :y2="y(tick)"
        style="stroke: var(--evo-line, #443b41)"
      />
      <text :x="LEFT - 6" :y="y(tick) + 4" text-anchor="end">{{ tick }}%</text>
    </g>
    <g
      v-for="(mark, i) in marks"
      :key="mark.key"
      class="mark"
      tabindex="0"
      role="img"
      :aria-label="tip(mark).replace('\n', '. ')"
      v-on="tipOn(tip(mark))"
    >
      <rect :x="LEFT + slot * i" y="0" :width="slot" :height="HEIGHT - BOTTOM" fill="transparent" />
      <g :transform="`translate(${LEFT + slot * (i + 0.5)} ${y(mark.share)})`">
        <path fill="#e9dcc0" :d="`M-12 ${wax(mark)}V0H12V${wax(mark)}Z`" />
        <path fill="#c9b792" :d="`M4 ${wax(mark)}V0H12V${wax(mark)}Z`" />
        <!-- a cera escorrida, só quando a vela tem altura para ela -->
        <path v-if="wax(mark) > 24" fill="#f7efdc" d="M-12 0h9v16a3 3 0 0 1-6 0v-5a1.5 1.5 0 0 0-3 0Z" />
        <path stroke="#3a2a1c" stroke-width="2" d="M0 0v-6" />
        <g transform="translate(0 -4)">
          <circle cy="-11" r="17" fill="#ffb84d" opacity=".16" />
          <g class="flame" :style="{ animationDelay: `${-i * 0.7}s` }">
            <path fill="#ff9a2e" d="M0-26C2-18 8-14 8-7A8 8 0 0 1-8-7C-8-14-1-16 0-26Z" />
            <path fill="#ffe9a8" d="M0-16C1-11 4-9 4-5A4 4 0 0 1-4-5C-4-9 0-10 0-16Z" />
          </g>
        </g>
        <path fill="#8d8790" :transform="`translate(0 ${wax(mark)})`" d="M-24 0h48l-7 7h-34Z" />
        <text class="value" x="15" y="-12">{{ mark.share }}%</text>
      </g>
      <text :x="LEFT + slot * (i + 0.5)" :y="HEIGHT - 6" text-anchor="middle">{{ mark.label }}</text>
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useElementSize } from '@vueuse/core';
import { useChartTip } from '~/features/evolution/composables/useChartTip';
import type { LengthMark } from '~/features/evolution/utils/focus';

const props = defineProps<{ marks: LengthMark[] }>();
const { tipOn } = useChartTip();

const HEIGHT = 215;
const LEFT = 46;
const TOP = 52;
const BOTTOM = 34;

const svg = ref<SVGSVGElement | null>(null);
const size = useElementSize(svg);
const width = computed(() => size.width.value || 480);
const slot = computed(() => (width.value - LEFT) / props.marks.length);
const y = (share: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - share / 100);
const wax = ({ share }: LengthMark) => y(0) - y(share);
const tip = ({ name, share, sessions }: LengthMark) =>
  `Sessões de ${name}\n${share}% de ${sessions} chegaram ao fim`;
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

svg .value {
  fill: var(--evo-ink, #f5ecd6);
  font-weight: 600;
}

.mark:focus-visible {
  outline: 3px solid var(--evo-accent, #ffe19a);
}

/* sem trava de prefers-reduced-motion, como as chamas das salas */
.flame {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  animation: flame 1.9s ease-in-out infinite alternate;
}

@keyframes flame {
  from {
    transform: scale(0.92, 0.9) skewX(-3deg);
  }
  50% {
    transform: scale(1, 1.05) skewX(2deg);
  }
  to {
    transform: scale(0.95, 0.96) skewX(3deg);
  }
}
</style>
