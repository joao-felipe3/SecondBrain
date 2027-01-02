<!-- O prato de uma refeição: servido, comido (com o visto), trocado de plano ou ainda vazio. -->
<template>
  <svg
    viewBox="-33 -33 66 66"
    class="plate"
    :class="[`is-${tone}`, { 'is-now': now, 'has-bolt': bolt && tone === 'planned' }]"
    aria-hidden="true"
  >
    <template v-if="tone === 'empty'">
      <circle r="28" class="plate-blank" />
      <path d="M-8 0H8M0 -8V8" class="plate-plus" />
    </template>
    <template v-else>
      <circle cx="2" cy="3" r="31" fill="#0006" />
      <circle r="31" fill="#f4e7c9" stroke="#3a1d0b" stroke-width="1.7" />
      <circle r="26.5" class="plate-band" />
      <circle r="21.5" fill="#fffdf4" stroke="#d9c8a4" stroke-width="1.5" />
      <!-- eslint-disable-next-line vue/no-v-html -- desenho fixo, escrito aqui embaixo -->
      <g class="plate-food" v-html="FOODS[food]" />
      <path
        v-if="now"
        d="M-9 -34q-4 -4 0 -8t0 -7M0 -36q-4 -4 0 -8t0 -7M9 -34q-4 -4 0 -8t0 -7"
        class="plate-steam"
      />
      <g v-if="bolt && tone === 'planned'" transform="translate(21 20)" class="plate-seal">
        <circle r="10.5" />
        <path d="M1.5 -7L-4.5 1H0L-1.500 7L4.5 -1H0z" />
      </g>
      <g v-if="tone !== 'planned'" transform="translate(21 20)" class="plate-seal">
        <circle r="10.5" />
        <path :d="tone === 'done' ? 'M-4.5 0l3.300 3.800L5 -4' : 'M-5 -2H4L1 -5M5 2H-4L-1 5'" />
      </g>
    </template>
  </svg>
</template>

<script lang="ts">
import type { PlateFood, PlateTone } from '../phoneKitchen';

const FOODS: Record<PlateFood, string> = {
  // ovo estalado e torrada
  eggs: '<path d="M-15 3C-16-7-9-12-3-11C5-10 8-4 6 4C4 11-12 12-15 3z" fill="#fffdf6"/><circle cx="-5" cy="-1" r="5" fill="#f3b233"/><path d="M2-12C7-17 16-12 15-6L9 8C7 11 3 10 3 7z" fill="#d99a4e"/><path d="M7-10l4 3M6-5l5 3M5 1l4 2" stroke="#8d5420" fill="none"/>',
  // arroz, frango, brócolis e tomate
  lunch:
    '<path d="M-16-1C-15-12-4-15 1-11C4-7 0 2-4 5C-10 8-16 6-16-1z" fill="#fff8e2"/><path d="M-12-3l2 1M-7-7l2 1M-8 1l2-1M-3-3l2 1" stroke="#cbb27e" fill="none"/><path d="M0 9C-4 3 3-5 10-4C17-3 17 5 12 9C8 13 3 13 0 9z" fill="#c9793a"/><path d="M5 2l6 5M8-1l6 5" stroke="#8a4517" fill="none"/><path d="M4-9a4 4 0 0 1 4-5a4 4 0 0 1 7 2a3.5 3.5 0 0 1 0 6l-4 2z" fill="#5f9a4c"/><circle cx="-8" cy="11" r="3.6" fill="#d8432a"/>',
  // maçã e banana
  snack:
    '<path d="M7 11C13 9 16 3 15-4L18-5C20 4 16 13 9 15z" fill="#f0c045"/><path d="M-3-5C-12-11-17-1-13 6C-10 13-5 12-2 10C2 12 7 12 9 4C11-5 4-10-3-5z" fill="#d8432a"/><path d="M-3-5C-3-9-1-12 2-13" fill="none"/><path d="M1-9C4-14 9-13 11-11C8-8 4-7 1-9z" fill="#5f9a4c"/><path d="M-10-1C-10-4-8-5-7-5" stroke="#fffb" stroke-width="2" fill="none"/>',
  // sopa de abóbora
  soup: '<circle r="15" fill="#d9822b"/><path d="M-10-3C-7-10 3-11 8-6" stroke="#f0b35c" stroke-width="2.5" fill="none"/><circle cx="-5" cy="2" r="3.5" fill="#f0a23c"/><circle cx="3" cy="7" r="2.6" fill="#fff2cf"/><path d="M3 1l6-2M0-5l4 3" stroke="#5f9a4c" stroke-width="3" fill="none"/>',
  // macarrão com tomate
  pasta:
    '<path d="M-15 2C-15-9-6-13 1-12C10-11 16-5 14 3C12 11 3 13-4 12C-11 11-15 8-15 2z" fill="#f0c86a"/><path d="M-10 2C-8-6 2-9 8-3M-6 7C-4-2 5-4 10 3M-11-3C-5-10 4-11 9-7" fill="none" stroke="#b9822f" stroke-width="1.8"/><circle cx="1" cy="1" r="5" fill="#d8432a"/><path d="M0 0c2-5 5-5 7-4c-1 3-3 5-7 4z" fill="#5f9a4c"/>',
  // pão, alface e tomate
  sandwich:
    '<path d="M-15-2C-15-10 15-10 15-2z" fill="#d99a4e"/><path d="M-16-1q4 4 8 0t8 0t8 0t8 0v4H-16z" fill="#5f9a4c"/><path d="M-14 4H14V7H-14z" fill="#d8432a"/><path d="M-15 7H15C15 12 11 13 8 13H-8C-11 13-15 12-15 7z" fill="#d99a4e"/>',
};
</script>

<script setup lang="ts">
defineProps<{
  tone: PlateTone;
  food: PlateFood;
  now?: boolean;
  /** vale o Plano B: um raio no canto */
  bolt?: boolean;
}>();
</script>

<style scoped>
.plate {
  flex: none;
  overflow: visible;
}

.plate-blank {
  fill: var(--plate-blank, #1d0f0766);
  stroke: var(--plate-rim, #b9935a);
  stroke-width: 1.8;
  stroke-dasharray: 4.4 4.4;
}

.plate-plus {
  fill: none;
  stroke: var(--plate-plus, #e0c698);
  stroke-width: 2.6;
  stroke-linecap: round;
}

.is-now .plate-blank {
  stroke: #ffd98a;
}

.plate-band {
  fill: none;
  stroke: #5f7fa0;
  stroke-width: 1.8;
  stroke-dasharray: 5 2.5;
}

.is-now .plate-band {
  stroke: #a33322;
  stroke-dasharray: none;
}

.plate-food {
  stroke: #3a1d0b;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.is-done .plate-food,
.is-skipped .plate-food {
  opacity: 0.5;
}

.plate-steam {
  display: var(--plate-steam, inline);
  fill: none;
  stroke: #fff3d6;
  stroke-width: 2;
  stroke-linecap: round;
  opacity: 0.6;
  animation: plate-steam 3.4s ease-in-out infinite;
}

@keyframes plate-steam {
  50% {
    opacity: 0.25;
    transform: translateY(-2px);
  }
}

.plate-seal circle {
  fill: #3f7f4c;
  stroke: #e5d08a;
  stroke-width: 1.7;
}

.has-bolt .plate-seal circle {
  fill: #fff3d0;
  stroke: #7a4a0c;
}

.has-bolt .plate-seal path {
  fill: #d08a1e;
  stroke: #7a4a0c;
  stroke-width: 1;
}

.is-skipped .plate-seal circle {
  fill: #a8762a;
}

.plate-seal path {
  fill: none;
  stroke: #fff6dc;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.is-skipped .plate-seal path {
  stroke-width: 1.8;
}

@media (prefers-reduced-motion: reduce) {
  .plate-steam {
    animation: none;
  }
}
</style>
