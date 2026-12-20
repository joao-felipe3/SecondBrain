<template>
  <!-- o mapa da floresta: o foco dissipa a névoa, e a lamparina mostra o risco dos caminhos da escolha -->
  <figure class="map">
    <svg viewBox="0 0 600 220" role="img" :aria-label="summary">
      <rect class="map-paper" width="600" height="220" />
      <path v-if="forest" class="map-river" d="M352 -10 C 330 60, 372 110, 344 230" />
      <path v-if="forest" class="map-bridge" d="M330 118 h34 M330 130 h34" />
      <g v-if="forest" class="map-trees">
        <path v-for="(tree, i) in TREES" :key="i" :d="`M${tree[0]} ${tree[1]} l8 -18 l8 18 z`" />
      </g>
      <path class="map-trail" :d="trail(points.length - 1)" />

      <defs>
        <!-- área em coordenadas do mapa: pela caixa do desenho, o desfoque do traço sairia cortado -->
        <filter
          :id="`${uid}-soft`"
          filterUnits="userSpaceOnUse"
          x="-80"
          y="-80"
          width="760"
          height="380"
        >
          <feGaussianBlur stdDeviation="12" />
        </filter>
        <mask :id="`${uid}-fog`" maskUnits="userSpaceOnUse" x="0" y="0" width="600" height="220">
          <rect width="600" height="220" fill="#fff" />
          <g :filter="`url(#${uid}-soft)`" stroke="#000" fill="#000">
            <circle :cx="points[0]![0]" :cy="points[0]![1]" r="40" />
            <path :d="trail(here)" fill="none" stroke-width="78" stroke-linecap="round" />
          </g>
        </mask>
      </defs>
      <rect class="map-fog" width="600" height="220" :mask="`url(#${uid}-fog)`" />

      <circle v-if="lampLit" class="map-glow" :cx="points[here]![0]" :cy="points[here]![1]" r="52" />
      <g v-for="fork in forks" :key="fork.id" class="map-fork" :class="`is-${fork.tone}`">
        <path :d="fork.d" />
        <circle :cx="fork.x" :cy="fork.y" r="10" />
        <text :x="fork.x" :y="fork.y + 4.5">{{ fork.mark }}</text>
      </g>

      <g v-for="stop in stops" :key="stop.focus" class="map-stop" :class="{ 'is-known': stop.title }">
        <circle :cx="points[stop.focus]![0]" :cy="points[stop.focus]![1]" r="9" />
        <text class="map-number" :x="points[stop.focus]![0]" :y="points[stop.focus]![1] + 3.5">
          {{ stop.title ? stop.focus : '?' }}
        </text>
      </g>
      <circle class="map-hero" :cx="points[here]![0]" :cy="points[here]![1]" r="14" />
    </svg>

    <figcaption>
      <p>{{ summary }}</p>
      <ul v-if="forks.length">
        <li v-for="fork in forks" :key="fork.id" :class="`is-${fork.tone}`">
          <b>{{ fork.mark }}</b> {{ fork.label }}: {{ fork.risk }}
        </li>
      </ul>
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import { regionOf } from '~/features/adventure/composables/regions';
import { computed, useId } from 'vue';
import type { AdventureView } from '~/features/adventure/composables/useAdventure';

const props = defineProps<{ view: AdventureView }>();

type Point = [number, number];
/**
 * A entrada da floresta e um lugar por foco; o primeiro roteiro tinha oito, o segundo tem doze.
 * Depois de um foco com escolha, o lugar seguinte fica entre as letras dos caminhos, sem cobrir nenhuma.
 */
const EIGHT: Point[] = [
  [28, 188],
  [85, 160],
  [145, 178],
  [190, 122],
  [262, 140],
  [312, 92],
  [385, 124],
  [455, 72],
  [545, 56],
];
const TWELVE: Point[] = [
  [28, 188],
  [70, 158],
  [114, 178],
  [152, 148],
  [196, 146],
  [238, 116],
  [282, 138],
  [347, 124],
  [392, 126],
  [434, 96],
  [478, 118],
  [512, 78],
  [560, 78],
];
const TREES: [number, number][] = [
  [40, 70],
  [62, 88],
  [105, 58],
  [128, 104],
  [220, 62],
  [240, 196],
  [288, 44],
  [300, 188],
  [395, 186],
  [420, 40],
  [470, 150],
  [500, 176],
  [520, 122],
  [560, 160],
];

const uid = useId();
const forest = computed(() => !props.view.region || props.view.region === 'forest');
/** fora da floresta, a trilha vai em vaivém: a entrada e um lugar por foco, em fileiras de oito */
const winding = (length: number) => {
  const step = length > 23 ? 50 : 70;
  return Array.from({ length: length + 1 }, (_, i): [number, number] => {
    const row = Math.floor(i / 8);
    const col = row % 2 ? 7 - (i % 8) : i % 8;
    return [40 + col * 74, (step === 50 ? 30 : 40) + row * step + (col % 2) * 16];
  });
};
const points = computed(() => {
  if (!forest.value) return winding(props.view.length);
  return props.view.length > 8 ? TWELVE : EIGHT;
});
const stops = computed(() => props.view.stops ?? []);
const here = computed(() => Math.min(props.view.focusDone, points.value.length - 1));
const lampLit = computed(() => props.view.lampLit);

const trail = (to: number) =>
  points.value
    .slice(0, to + 1)
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`)
    .join(' ');

/** um caminho por opção da decisão pendente; sem a lamparina não se sabe o que há em nenhum */
const forks = computed(() => {
  const options = props.view.decision?.options ?? [];
  const [x, y] = points.value[here.value]!;
  return options.map((option, i) => {
    const up = (i - (options.length - 1) / 2) * 44;
    const tone = option.risky === null ? 'dark' : option.risky ? 'risky' : 'safe';
    return {
      id: option.id,
      label: option.label,
      tone,
      mark: String.fromCharCode(65 + i),
      risk: tone === 'dark' ? 'no escuro' : tone === 'risky' ? `dado ${option.target}+` : 'sem risco',
      d: `M${x} ${y} q 20 ${up * 0.2} 34 ${up}`,
      x: x + 42,
      y: y + up,
    };
  });
});

const summary = computed(() => {
  const last = [...stops.value].reverse().find((stop) => stop.title);
  const region = regionOf(props.view.region).to.toLowerCase();
  const place = last ? `Você está em: ${last.title}.` : `A névoa ainda cobre ${region}.`;
  return `${place} ${Math.min(props.view.focusDone, props.view.length)} de ${props.view.length} trechos revelados.`;
});
</script>

<style scoped>
.map {
  margin: 0.5rem 0;
}
.map svg {
  display: block;
  width: 100%;
  border: 2px solid #8a6231;
  border-radius: 10px;
}
.map-paper {
  fill: #e3cd94;
}
.map-river {
  fill: none;
  stroke: #5b8aa6;
  stroke-width: 12;
  stroke-linecap: round;
}
.map-bridge {
  fill: none;
  stroke: #5a3a1c;
  stroke-width: 4;
}
.map-trees {
  fill: #4f6b39;
}
.map-trail {
  fill: none;
  stroke: #7a4a24;
  stroke-width: 3;
  stroke-dasharray: 7 6;
}
.map-fog {
  fill: #5d677d;
  opacity: 0.95;
}
.map-glow {
  fill: #ffca5c;
  opacity: 0.35;
}
.map-stop circle {
  fill: #7d869a;
  stroke: #2b190d;
  stroke-width: 2;
}
.map-stop.is-known circle {
  fill: #f6e7c4;
}
.map-number {
  fill: #2b190d;
  font-size: 11px;
  font-weight: 700;
  text-anchor: middle;
}
.map-hero {
  fill: none;
  stroke: #9b2c1a;
  stroke-width: 3;
}
.map-fork path {
  fill: none;
  stroke: currentColor;
  stroke-width: 3;
  stroke-dasharray: 4 4;
}
.map-fork circle {
  fill: currentColor;
  stroke: #f6e7c4;
  stroke-width: 1.5;
}
.map-fork text {
  fill: #fff;
  font-size: 13px;
  font-weight: 700;
  text-anchor: middle;
}
.map-fork.is-dark {
  color: #2f3442;
}
.map-fork.is-safe {
  color: #2f6b2a;
}
.map-fork.is-risky {
  color: #9b2c1a;
}
.map figcaption {
  font-size: 0.85rem;
}
.map figcaption p {
  margin: 0.3rem 0 0;
}
.map ul {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.9rem;
  margin: 0.2rem 0 0;
  padding: 0;
  list-style: none;
}
.map li.is-risky {
  color: #9b2c1a;
}
.map li.is-safe {
  color: #2f6b2a;
}
</style>
