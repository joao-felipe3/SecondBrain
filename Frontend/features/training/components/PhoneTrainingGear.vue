<!-- O aparelho de um exercício num botão de couro: barra, halter, polia, o próprio corpo ou o coração do cardio. -->
<template>
  <span class="tp-round">
    <svg viewBox="-14 -14 28 28" width="25" height="25" aria-hidden="true">
      <path :d="PATHS[name]" />
      <circle v-if="name === 'pulley'" cy="-6" r="3" />
      <circle v-if="name === 'body'" cx="8" cy="-3" r="2.8" />
    </svg>
  </span>
</template>

<script setup lang="ts">
import type { Gear } from '../phoneTrainingPages';

defineProps<{ name: Gear }>();

const PATHS: Record<Gear, string> = {
  barbell: 'M-13 0H13M-9 -7V7M9 -7V7M-12.5 -4V4M12.5 -4V4',
  dumbbell: 'M-5 0H5M-6 -6V6M6 -6V6M-10 -4V4M10 -4V4',
  pulley: 'M-9 -10H9M0 -10V-9M-9 2L0 -3L9 2M-9 2V5M9 2V5M-4 10H4V7H-4z',
  body: 'M4 -1L-10 5M4 -1V6H8',
  heart: 'M0 8S-9 2 -9 -3.5A4.6 4.6 0 0 1 0 -5A4.6 4.6 0 0 1 9 -3.5C9 2 0 8 0 8z',
};
</script>

<style scoped>
svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
