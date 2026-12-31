<!-- Um tomo desenhado no traço da sala: contorno escuro, cor chapada, luz de vela. Vive dentro de um <svg>. -->
<template>
  <g class="academy-book">
    <polygon class="ab-shadow" :points="geo.contact" />
    <polygon class="ab-shadow is-wall" :points="geo.wall" />
    <template v-if="place.side">
      <polygon class="ab-ink" :points="geo.cover" :fill="color" />
      <polygon :points="geo.cover" fill="#000" opacity="0.3" />
    </template>
    <polygon v-if="place.top" class="ab-ink" :points="geo.pages" fill="#c9a877" />
    <polygon class="ab-ink" :points="geo.spine" :fill="color" />
    <polygon :points="geo.spine" fill="url(#ab-volume)" />
    <polygon :points="geo.spine" fill="url(#ab-light)" />
    <g v-for="(band, i) in geo.bands" :key="i">
      <line v-bind="band" stroke="#2a1109" stroke-width="3.4" opacity="0.8" />
      <line v-bind="band" stroke="#d3a95a" stroke-width="1.7" :opacity="title ? 0.95 : 0.6" />
    </g>
    <text v-if="title" class="ab-title" :transform="geo.titleTransform" :font-size="geo.fontSize">
      {{ title }}
    </text>
    <polygon v-if="active" class="ab-ink" :points="geo.ribbon" fill="#b23a24" />
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { shelfY, type BookSlot } from './academyBooks';

const props = withDefaults(
  defineProps<{
    place: BookSlot;
    color: string;
    title?: string;
    active?: boolean;
    lean?: number;
  }>(),
  { title: '', active: false, lean: 0 },
);

type Point = [number, number];
const points = (list: Point[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

const geo = computed(() => {
  const { x, w, h, side } = props.place;
  const pull = props.active ? 5 : 0;
  const y = (at: number) => shelfY(props.place, at);
  const bl: Point = [x, y(x) + pull];
  const br: Point = [x + w, y(x + w) + pull];
  const tl: Point = [x + props.lean, y(x) - h + pull];
  const tr: Point = [x + w + props.lean, y(x + w) - h + pull];
  const at = (u: number, v: number): Point => [
    tl[0] + (tr[0] - tl[0]) * u + (bl[0] - tl[0]) * v,
    tl[1] + (tr[1] - tl[1]) * u + (bl[1] - tl[1]) * v,
  ];
  const bands = [0.11, 0.17, 0.83, 0.89].map((v) => {
    const [x1, y1] = at(0.07, v);
    const [x2, y2] = at(0.93, v);
    return { x1, y1, x2, y2 };
  });
  const [cx, cy] = at(0.5, 0.5);
  const slope = (y(x + w) - y(x)) / w;
  const mid = x + w / 2;
  const low = y(mid) + pull;
  return {
    contact: points([
      [bl[0] - 3, bl[1] + 1],
      [br[0] + 9, br[1] + 1],
      [br[0] + 13, br[1] - 5],
      [bl[0] + 4, bl[1] - 4],
    ]),
    wall: points([tr, [tr[0] + 9, tr[1] + 5], [br[0] + 9, br[1] - 3], br]),
    cover: points([[tl[0] - side, tl[1] - 4], tl, bl, [bl[0] - side, bl[1] - 5]]),
    pages: points([tl, tr, [tr[0] + 5, tr[1] - 7], [tl[0] + 5, tl[1] - 7]]),
    spine: points([tl, tr, br, bl]),
    bands,
    titleTransform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(90) skewX(${(slope * 57).toFixed(1)})`,
    fontSize: Math.min(w * 0.55, (h * 0.6) / (Math.max(props.title.length, 1) * 0.55)).toFixed(1),
    ribbon: points([
      [mid - 5, low],
      [mid + 5, low + 0.5],
      [mid + 6, low + 26],
      [mid, low + 19],
      [mid - 6, low + 26],
    ]),
  };
});
</script>

<style scoped>
.ab-ink {
  stroke: #2a1109;
  stroke-width: 2.2;
  stroke-linejoin: round;
}
.ab-shadow {
  fill: #140500;
  opacity: 0.5;
}
.ab-shadow.is-wall {
  opacity: 0.32;
}
.ab-title {
  fill: #f0cf86;
  stroke: #2a1109;
  stroke-width: 0.9;
  paint-order: stroke;
  font-family: Georgia, serif;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}
</style>
