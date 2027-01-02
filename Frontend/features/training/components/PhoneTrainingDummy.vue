<!--
  O boneco de madeira do campo, para dizer onde dói: cada região é um botão ligado à junta dela, e a escolhida acende.
  O desenho acompanha o tamanho do quadro, para os fios saírem sempre da beirada dos botões.
-->
<template>
  <div ref="frame" class="dummy" role="group" aria-label="Onde dói">
    <svg :viewBox="`0 0 ${size.w} ${size.h}`" aria-hidden="true">
      <defs>
        <linearGradient :id="`${id}-wood`" x2="1">
          <stop stop-color="#e3b477" />
          <stop offset=".55" stop-color="#cf965a" />
          <stop offset="1" stop-color="#a56c38" />
        </linearGradient>
        <radialGradient :id="`${id}-glow`">
          <stop stop-color="#ff6a3c" stop-opacity=".75" />
          <stop offset="1" stop-color="#ff6a3c" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse :cx="middle" :cy="226 * k" rx="52" ry="7" fill="#6b431d33" />
      <path
        v-for="item in regions"
        :key="item.area"
        :d="item.thread"
        class="thread"
        :class="{ 'is-on': item.area === modelValue }"
      />
      <g :transform="`translate(${middle} 0) scale(${k})`">
        <g v-for="side in [1, -1]" :key="side" :transform="`scale(${side} 1)`" v-bind="wood">
          <path v-for="shape in LIMBS" :key="shape" :d="shape" />
        </g>
        <g v-bind="wood">
          <path d="M-23 56Q0 48 23 56Q26 76 16 94Q0 100 -16 94Q-26 76 -23 56z" />
          <path d="M-15 113Q0 108 15 113Q23 122 19 129Q0 140 -19 129Q-23 122 -15 113z" />
          <ellipse cy="22" rx="14.5" ry="18" />
        </g>
        <path d="M0 58V92M-14 68Q-7 74 0 70Q7 74 14 68M0 6V38M-12 20Q0 25 12 20" class="grain" />
        <template v-if="modelValue && modelValue !== 'other'">
          <circle
            v-for="ball in BALLS[modelValue]"
            :key="ball[0]"
            :cx="ball[0]"
            :cy="ball[1]"
            r="22"
            :fill="`url(#${id}-glow)`"
          />
        </template>
        <template v-for="(balls, area) in BALLS" :key="area">
          <g v-for="[x, y, r] in balls" :key="x" :class="{ 'is-on': area === modelValue }" class="ball">
            <circle :cx="x" :cy="y" :r="r" />
            <circle :cx="x - r * 0.3" :cy="y - r * 0.35" :r="r * 0.28" class="shine" />
          </g>
        </template>
      </g>
    </svg>
    <button
      v-for="item in regions"
      :key="item.area"
      type="button"
      :style="{ [item.left ? 'left' : 'right']: 0, top: `${item.top}px` }"
      :aria-pressed="item.area === modelValue"
      @click="$emit('update:modelValue', item.area)"
    >
      {{ PAIN_AREA_LABELS[item.area] }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, useId } from 'vue';
import { PAIN_AREA_LABELS, type PainBodyArea } from '../training.types';

defineProps<{ modelValue: PainBodyArea | null }>();
defineEmits<{ 'update:modelValue': [area: PainBodyArea] }>();

type Joint = Exclude<PainBodyArea, 'other'>;
type Ball = readonly [x: number, y: number, r: number];

const id = useId();
const wood = {
  fill: `url(#${id}-wood)`,
  stroke: '#4a2714',
  'stroke-width': 1.8,
  'stroke-linejoin': 'round',
} as const;

const pair = (x: number, y: number, r: number): Ball[] => [
  [-x, y, r],
  [x, y, r],
];
/** as juntas, no desenho de 236 de altura com o meio em 0 */
const BALLS: Record<Joint, readonly Ball[]> = {
  neck: [[0, 46, 5.5]],
  lower_back: [[0, 104, 8.5]],
  shoulder: pair(27, 61, 6.2),
  elbow: pair(37, 100, 5.2),
  wrist: pair(42, 135, 4.4),
  hip: pair(13, 125, 6.2),
  knee: pair(16, 168, 6),
  ankle: pair(17, 209, 4.8),
};

/** uma peça de madeira torneada entre duas juntas, mais gorda no meio */
function limb(x1: number, y1: number, x2: number, y2: number, w1: number, w2: number): string {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const mid = (side: 1 | -1) =>
    `${(x1 + x2) / 2 + side * s * (w1 + 1.8)} ${(y1 + y2) / 2 - side * c * (w1 + 1.8)}`;
  return `M${x1 + s * w1} ${y1 - c * w1}Q${mid(1)} ${x2 + s * w2} ${y2 - c * w2}L${x2 - s * w2} ${y2 + c * w2}Q${mid(-1)} ${x1 - s * w1} ${y1 + c * w1}z`;
}
const LIMBS = [
  limb(-28, 66, -36, 95, 6.5, 5),
  limb(-37.5, 104, -42, 131, 5, 3.8),
  'M-46 139Q-50 152 -43 158Q-37 155 -38 139z',
  limb(-13.5, 130, -16, 162, 9, 6.5),
  limb(-16, 174, -17, 205, 6.8, 4.6),
  'M-21 213Q-30 222 -24 224H-11L-12 213z',
];

const BUTTON = { w: 94, h: 44 };
const LEFT: Joint[] = ['neck', 'shoulder', 'elbow', 'wrist'];
const RIGHT: Joint[] = ['lower_back', 'hip', 'knee', 'ankle'];

const size = reactive({ w: 341, h: 236 });
const middle = computed(() => size.w / 2);
const k = computed(() => size.h / 236);
const regions = computed(() => {
  const gap = (size.h - BUTTON.h) / 3;
  const place = (area: Joint, i: number, left: boolean) => {
    const [x, y] = BALLS[area][left ? 0 : BALLS[area].length - 1]!;
    const top = i * gap;
    const row = top + BUTTON.h / 2;
    const out = left ? -1 : 1;
    const edge = left ? BUTTON.w : size.w - BUTTON.w;
    const joint = middle.value + (x + out * 9) * k.value;
    return {
      area,
      left,
      top,
      thread: `M${edge} ${row}H${edge - out * 12}L${joint} ${y * k.value}`,
    };
  };
  return [
    ...LEFT.map((area, i) => place(area, i, true)),
    ...RIGHT.map((area, i) => place(area, i, false)),
  ];
});

const frame = ref<HTMLElement | null>(null);
let observer: ResizeObserver | undefined;
onMounted(() => {
  if (typeof ResizeObserver === 'undefined' || !frame.value) return;
  observer = new ResizeObserver(([entry]) => {
    if (!entry?.contentRect.width) return;
    size.w = entry.contentRect.width;
    size.h = entry.contentRect.height;
  });
  observer.observe(frame.value);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
.dummy {
  position: relative;
  flex: none;
  align-self: center;
  width: 100%;
  max-width: 420px;
  height: 236px;
}

svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.thread {
  fill: none;
  stroke: #b9935a;
  stroke-width: 1.4;
  stroke-dasharray: 3 3;
}

.thread.is-on {
  stroke: #b5301c;
  stroke-width: 2.2;
  stroke-dasharray: none;
}

.grain {
  fill: none;
  stroke: #7a4a22;
  stroke-width: 1.2;
  opacity: 0.58;
}

.ball {
  fill: #b9822f;
  stroke: #4a2714;
  stroke-width: 1.8;
}

.ball.is-on {
  fill: #d8432a;
}

.shine {
  fill: #fff;
  stroke: none;
  opacity: 0.55;
}

button {
  position: absolute;
  width: 94px;
  height: 44px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  box-shadow: 0 2px 0 #c9a566;
  color: #3a2412;
  font: 600 0.8rem var(--font-guild-body);
  text-align: center;
}

button[aria-pressed='true'] {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #6d2014);
  box-shadow: inset 0 0 0 2px #e5b65c66;
  color: #fdeec6;
}

@media (max-height: 780px) {
  .dummy {
    height: 196px;
  }
}
</style>
