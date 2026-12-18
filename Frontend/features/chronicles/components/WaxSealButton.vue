<template>
  <!-- a ação da folha é um lacre de cera prensado no papel, com o nome escrito à tinta ao lado -->
  <button type="button" class="wax-seal" :disabled="busy" :aria-busy="busy">
    <svg class="wax-seal__wax" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient :id="`${uid}-wax`" cx="38%" cy="32%" r="75%">
          <stop offset="0" stop-color="#d4462c" />
          <stop offset="0.45" stop-color="#a3200f" />
          <stop offset="1" stop-color="#5e0d05" />
        </radialGradient>
        <radialGradient :id="`${uid}-gloss`" cx="34%" cy="26%" r="34%">
          <stop offset="0" stop-color="#ffd7c4" stop-opacity="0.45" />
          <stop offset="1" stop-color="#ffd7c4" stop-opacity="0" />
        </radialGradient>
      </defs>
      <path :d="WAX" :fill="`url(#${uid}-wax)`" />
      <path :d="WAX" :fill="`url(#${uid}-gloss)`" />
      <!-- a marca do sinete: aro e emblema afundados na cera (luz de cima à esquerda) -->
      <g class="wax-seal__stamp">
        <g transform="translate(0.9 1.1)" class="wax-seal__lit">
          <circle cx="50" cy="50" r="31" />
          <path :d="EMBLEMS[emblem]" />
        </g>
        <g class="wax-seal__sunk">
          <circle cx="50" cy="50" r="31" />
          <path :d="EMBLEMS[emblem]" />
        </g>
      </g>
    </svg>
    <span class="wax-seal__label">{{ busy ? busyLabel : label }}</span>
  </button>
</template>

<script setup lang="ts">
import { useId } from 'vue';

defineProps<{
  label: string;
  busyLabel: string;
  busy?: boolean;
  /** quill: o Mestre (escrita); note: o Bardo (canto) */
  emblem: 'quill' | 'note';
}>();

const uid = `wax-${useId()}`;

/** borda irregular de cera derramada (14 pontos sorteados em volta de r=45) */
const WAX =
  'M93.9 50C93.2 56.5 91.1 62.6 88.5 68.6C86 74.5 83.5 82.2 78.7 85.9C73.8 89.7 65.9 89.8 59.4 91.2C53 92.6 46.1 95.2 39.9 94.1C33.8 93 27.1 88.8 22.5 84.5C17.8 80.2 14.9 74 12 68.3C9.1 62.5 4.9 56.1 5 50C5 43.9 9.2 37.6 12.1 31.8C15 26 17.5 19 22.2 15.1C27 11.3 34.4 9.9 40.6 8.8C46.8 7.7 53.2 7.6 59.4 8.7C65.6 9.7 72.3 11.7 77.8 15.2C83.3 18.7 89.7 23.8 92.4 29.6C95.1 35.4 94.5 43.5 93.9 50Z';

const EMBLEMS = {
  quill:
    'M66 29C52 33 43 45 40 62L36 70L38 71L42 64C55 60 63 48 66 29ZM62 35C54 41 48 50 43 61L44.5 61.5C49 51 55 42 62 35Z',
  note: 'M46 34L46 61A7 5.5 -20 1 0 49 66L49 41C55 43 60 46 60 53C63 46 59 38 49 34Z',
} as const;
</script>

<style scoped>
.wax-seal {
  display: inline-flex;
  align-items: center;
  gap: 0.45em;
  margin-top: 4px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink, #2e1503);
  font-family: 'Alegreya SC', Georgia, serif;
  font-size: 0.95em;
  font-weight: 500;
  cursor: pointer;
}
.wax-seal__wax {
  flex: none;
  width: 2.5em;
  height: 2.5em;
  filter: drop-shadow(0 0.12em 0.08em rgba(40, 10, 0, 0.55));
  transition:
    transform 0.15s ease,
    filter 0.15s ease;
}
.wax-seal__stamp circle {
  fill: none;
  stroke-width: 2.2;
}
.wax-seal__lit circle {
  stroke: rgba(255, 196, 170, 0.35);
}
.wax-seal__lit path {
  fill: rgba(255, 196, 170, 0.35);
}
.wax-seal__sunk circle {
  stroke: #4c0a04;
}
.wax-seal__sunk path {
  fill: #5a0c05;
}
/* o nome da ação é tinta no papel, com um traço de pena embaixo */
.wax-seal__label {
  padding-bottom: 1px;
  border-bottom: 1px solid rgba(46, 21, 3, 0.45);
  line-height: 1.15;
  text-align: left;
}
.wax-seal:hover:not(:disabled) .wax-seal__wax {
  transform: translateY(-1px) rotate(-4deg);
  filter: drop-shadow(0 0.2em 0.12em rgba(40, 10, 0, 0.6));
}
.wax-seal:hover:not(:disabled) .wax-seal__label {
  border-bottom-color: var(--seal, #8e1408);
}
.wax-seal:active:not(:disabled) .wax-seal__wax {
  transform: scale(0.94);
  filter: drop-shadow(0 0.05em 0.04em rgba(40, 10, 0, 0.6));
}
.wax-seal:focus-visible {
  outline: 2px dotted var(--seal, #8e1408);
  outline-offset: 3px;
}
.wax-seal:disabled {
  cursor: default;
}
.wax-seal:disabled .wax-seal__wax {
  animation: wax-pressing 1.1s ease-in-out infinite;
}
.wax-seal:disabled .wax-seal__label {
  opacity: 0.7;
}
@keyframes wax-pressing {
  50% {
    transform: scale(0.94);
  }
}
@media (prefers-reduced-motion: reduce) {
  .wax-seal__wax {
    transition: none;
  }
  .wax-seal:disabled .wax-seal__wax {
    animation: none;
  }
}
</style>
