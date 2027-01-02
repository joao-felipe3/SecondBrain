<!-- A ampulheta do descanso: `left` é a parte da areia que ainda está em cima (de 0 a 1). -->
<template>
  <svg class="hourglass" viewBox="0 0 66 100" aria-hidden="true">
    <defs>
      <clipPath :id="`${id}-top`">
        <path d="M14 11H52C52 32 36 42 36 50H30C30 42 14 32 14 11z" />
      </clipPath>
      <clipPath :id="`${id}-low`">
        <path d="M30 50H36C36 58 52 68 52 89H14C14 68 30 58 30 50z" />
      </clipPath>
    </defs>
    <path
      d="M14 11H52C52 32 36 42 36 50C36 58 52 68 52 89H14C14 68 30 58 30 50C30 42 14 32 14 11z"
      fill="#fffdf6cc"
      stroke="#3a1d0b"
      stroke-width="2"
    />
    <g fill="#e0a13c">
      <rect :clip-path="`url(#${id}-top)`" x="10" :y="11 + 36 * (1 - left)" width="46" height="40" />
      <path :clip-path="`url(#${id}-low)`" :d="fallen" />
      <path v-if="left > 0" d="M32 46h2v40h-2z" />
    </g>
    <path d="M20 17q1 12 8 20" fill="none" stroke="#fffc" stroke-width="3" stroke-linecap="round" />
    <g fill="#8a5428" stroke="#3a1d0b" stroke-width="2">
      <path d="M8 11h4v78H8zM54 11h4v78h-4z" />
      <rect x="5" y="3" width="56" height="8" rx="3" />
      <rect x="5" y="89" width="56" height="8" rx="3" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';

const props = withDefaults(defineProps<{ left?: number }>(), { left: 0.5 });
const id = useId();
const fallen = computed(() => {
  const top = 89 - 34 * (1 - props.left);
  const side = 88 - 14 * (1 - props.left);
  return `M33 ${top}Q52 ${side} 54 92H12Q14 ${side} 33 ${top}z`;
});
</script>

<style scoped>
.hourglass {
  flex: none;
  height: var(--glass, 24px);
  aspect-ratio: 66 / 100;
}
</style>
