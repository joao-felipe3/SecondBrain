<!-- O escudo de um treino: verde é feito, vermelho é o de hoje, azul é marcado, e a folha é descanso. -->
<template>
  <svg viewBox="-24 -30 48 62" :class="`shield is-${tone}`" aria-hidden="true">
    <template v-if="tone === 'rest'">
      <circle cy="-2" r="16" class="peg" />
      <path :d="ICONS.leaf" class="peg-leaf" transform="translate(0 -2) scale(.95)" />
    </template>
    <template v-else>
      <path :d="SHIELD" class="rim" />
      <path :d="SHIELD" class="face" transform="scale(.83)" />
      <path d="M0 -19V21M-16 -3H16" class="cross" />
      <path :d="icon" class="icon" :class="{ 'is-solid': cardio && tone !== 'done' }" />
    </template>
  </svg>
</template>

<script lang="ts">
export type ShieldTone = 'done' | 'now' | 'planned' | 'rest';
</script>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ tone: ShieldTone; cardio?: boolean }>();

const SHIELD =
  'M0 -25C9 -20 15 -19 21 -20V1C21 14 10 22 0 28C-10 22 -21 14 -21 1V-20C-15 -19 -9 -20 0 -25z';
const ICONS = {
  check: 'M-7 0l5 5.5L8 -6',
  swords: 'M-8 -8L5 5M8 -8L-5 5M2 8l6 -6M-2 8l-6 -6M6 6l3 3M-6 6l-3 3',
  heart: 'M0 8S-9 2 -9 -3.5A4.6 4.6 0 0 1 0 -5A4.6 4.6 0 0 1 9 -3.5C9 2 0 8 0 8z',
  leaf: 'M-6 7C-7 -4 0 -8 8 -8C8 2 3 8 -6 7zM-8 9L3 -3',
};
const icon = computed(() =>
  props.tone === 'done' ? ICONS.check : props.cardio ? ICONS.heart : ICONS.swords,
);
</script>

<style scoped>
.shield {
  flex: none;
  overflow: visible;
}

.rim {
  fill: #c9943f;
  stroke: #1d0f07;
  stroke-width: 1.6;
  filter: drop-shadow(1.5px 3px 0 #0007);
}

.face {
  fill: var(--face);
  stroke: #1d0f07;
  stroke-width: 1.2;
}

.is-done {
  --face: #3d7a4b;
}

.is-now {
  --face: #b3361f;
}

.is-planned {
  --face: #3f6c94;
}

.cross {
  stroke: #ffffff24;
  stroke-width: 4;
}

.icon {
  fill: none;
  stroke: #fdeec6;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.icon.is-solid {
  fill: #fdeec6;
}

.peg {
  fill: var(--peg-fill, #1d0f0766);
  stroke: var(--peg-rim, #8a6a44);
  stroke-width: 1.6;
  stroke-dasharray: 3 4;
}

.peg-leaf {
  fill: none;
  stroke: var(--peg-leaf, #b9935a);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
