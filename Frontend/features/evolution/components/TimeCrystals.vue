<!--
  Horas por semana: cada coluna é um cristal e a ponta marca o total. Missões embaixo, manutenção em cima, e o tracejado
  no "normal" da própria pessoa.
-->
<template>
  <div>
    <svg
      ref="svg"
      :height="HEIGHT"
      role="group"
      aria-label="Tempo por semana, em missões e em manutenção"
    >
      <g v-for="tick in ticks" :key="tick">
        <line
          :x1="left"
          :x2="width - RIGHT"
          :y1="y(tick)"
          :y2="y(tick)"
          style="stroke: var(--evo-line, #443b41)"
        />
        <text :x="left - 6" :y="y(tick) + 4" text-anchor="end">{{ tick ? clock(tick) : '0' }}</text>
      </g>
      <g
        v-for="mark in marks"
        :key="mark.title"
        class="mark"
        tabindex="0"
        role="img"
        :aria-label="mark.tip.replaceAll('\n', '. ')"
        v-on="tipOn(mark.tip)"
      >
        <rect :x="mark.x - slot / 2" :y="TOP" :width="slot" :height="HEIGHT - TOP - BOTTOM" />
        <path v-for="part in mark.parts" :key="part.fill" :fill="part.fill" :d="part.d" />
      </g>
      <g v-if="usual !== null" class="usual">
        <line :x1="left" :x2="width - RIGHT" :y1="y(usual)" :y2="y(usual)" />
        <text :x="width - RIGHT" y="12" text-anchor="end">
          Tracejado: seu normal, {{ clock(usual) }}
        </text>
      </g>
      <text
        v-for="mark in marks.filter((m) => m.label)"
        :key="`d-${mark.title}`"
        :x="mark.x"
        :y="HEIGHT - 6"
        text-anchor="middle"
      >
        {{ mark.label }}
      </text>
    </svg>
    <p class="key">
      <span><i class="is-quest" />Missões</span>
      <span><i class="is-upkeep" />Manutenção</span>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useElementSize } from '@vueuse/core';
import { useChartTip } from '~/features/evolution/composables/useChartTip';
import { clock, timeTicks, type TimePoint } from '~/features/evolution/utils/evolution';

const props = defineProps<{ points: TimePoint[]; usual: number | null }>();
const { tipOn } = useChartTip();

const HEIGHT = 196;
const TOP = 26;
const BOTTOM = 28;
const RIGHT = 8;
/** cor do lado escuro e do lado que pega a luz */
const QUEST = ['#12a594', '#5fd6c7'] as const;
const UPKEEP = ['#c98a1e', '#eebd62'] as const;

const svg = ref<SVGSVGElement | null>(null);
const size = useElementSize(svg);
const width = computed(() => size.width.value || 640);

const ticks = computed(() =>
  timeTicks(Math.max(1, props.usual ?? 0, ...props.points.map((p) => p.quest + p.upkeep))),
);
const left = computed(() => (ticks.value[1]! < 60 ? 50 : 40));
const slot = computed(() => (width.value - left.value - RIGHT) / props.points.length);
const y = (minutes: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - minutes / ticks.value.at(-1)!);

/** Um pedaço de cristal, de `bottom` a `top`; o de cima termina em ponta. A face da esquerda pega a luz. */
function crystal(x: number, bottom: number, top: number, pointed: boolean, colors: readonly string[]) {
  const half = Math.min(22, slot.value - 5) / 2;
  const ridge = x - half * 0.28;
  const cut = pointed ? Math.min(9, bottom - top) : 0;
  const face = (right: number) =>
    `M${x - half} ${bottom}V${top + cut}${pointed ? `L${x} ${top}` : ''}L${right} ${top + cut}V${bottom}Z`;
  return [
    { fill: colors[0]!, d: face(x + half) },
    { fill: colors[1]!, d: face(ridge) },
  ];
}

const marks = computed(() => {
  const every = Math.ceil(props.points.length / (width.value < 420 ? 4 : 7));
  return props.points.map((point, i) => {
    const x = left.value + slot.value * (i + 0.5);
    const [base, middle, top] = [y(0), y(point.quest), y(point.quest + point.upkeep)];
    const gap = point.quest > 0 ? Math.min(2, (middle - top) / 2) : 0;
    return {
      x,
      title: point.title,
      label: (props.points.length - 1 - i) % every ? '' : point.label,
      tip: [
        point.title,
        `Missões: ${clock(point.quest)}`,
        `Manutenção: ${clock(point.upkeep)}`,
        `Total: ${clock(point.quest + point.upkeep)}`,
      ].join('\n'),
      parts: [
        ...(point.quest > 0 ? crystal(x, base, middle, point.upkeep <= 0, QUEST) : []),
        ...(point.upkeep > 0 ? crystal(x, middle - gap, top, true, UPKEEP) : []),
      ],
    };
  });
});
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

.mark rect {
  fill: transparent;
}

.mark:focus-visible {
  outline: 3px solid var(--evo-accent, #ffe19a);
}

.usual {
  pointer-events: none;
}

.usual line {
  stroke: var(--evo-muted, #c9bfb6);
  stroke-width: 1.5;
  stroke-dasharray: 6 4;
}

.key {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 10px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}

.key i {
  display: inline-block;
  width: 12px;
  height: 12px;
  margin-right: 6px;
  border-radius: 3px;
  vertical-align: -1px;
}

.is-quest {
  background: #12a594;
}

.is-upkeep {
  background: #c98a1e;
}
</style>
