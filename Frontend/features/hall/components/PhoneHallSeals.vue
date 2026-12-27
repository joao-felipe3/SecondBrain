<!--
  Selos de cera em relevo com fitas de seda entalhadas para o Saguão mobile:
  - queue-seal: fita vertical com selo de cera colorido por urgência (atrasada, próxima, futura)
  - late-seal: pequeno selo de cera rubi com pontas de fita para o selo "Atrasada"
-->
<template>
  <svg v-if="kind === 'late-seal'" viewBox="0 0 20 24" class="seal-svg is-late-seal" aria-hidden="true">
    <!-- pontas de fita de seda pendentes abaixo do selo -->
    <path
      d="M6.5 12.5 5 22.8l3.5-2.6 1.5 2.4V12.5Z"
      :fill="`url(#${ribbonId})`"
      stroke="#4a0905"
      stroke-width="0.6"
    />
    <path
      d="M13.5 12.5 15 22.8l-3.5-2.6L10 22.6V12.5Z"
      :fill="`url(#${ribbonId})`"
      stroke="#4a0905"
      stroke-width="0.6"
    />
    <!-- borda irregular de cera derretida -->
    <path
      d="M10 1.4c2.4 0 4.5.9 5.7 2.4 1.3 1.5 1.8 3.6 1.4 5.7-.4 2-1.8 3.8-3.7 4.7-1.9.9-4.3 1-6.3.2-2-.8-3.6-2.5-4.1-4.5-.5-2.1 0-4.3 1.4-5.9C5.8 2.3 7.8 1.4 10 1.4Z"
      :fill="`url(#${waxOuterId})`"
      stroke="#4b0905"
      stroke-width="0.7"
    />
    <circle
      cx="10"
      cy="8.4"
      r="5"
      :fill="`url(#${waxInnerId})`"
      stroke="#f1a28c"
      stroke-width="0.55"
      opacity="0.92"
    />
    <path d="M8 9.2c.7-1.6 2-2.7 4-3.1-.8 1.4-1.8 2.6-3.1 3.5l-.9-.4Z" fill="#ffd9c4" opacity="0.78" />
    <defs>
      <linearGradient :id="ribbonId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#b8291f" />
        <stop offset="100%" stop-color="#610c07" />
      </linearGradient>
      <radialGradient :id="waxOuterId" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#e44b3c" />
        <stop offset="56%" stop-color="#9e1b13" />
        <stop offset="100%" stop-color="#5a0b06" />
      </radialGradient>
      <radialGradient :id="waxInnerId" cx="34%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#c93023" />
        <stop offset="68%" stop-color="#7d120b" />
        <stop offset="100%" stop-color="#590a05" />
      </radialGradient>
    </defs>
  </svg>

  <svg v-else viewBox="0 0 28 50" class="seal-svg is-queue-seal" aria-hidden="true">
    <!-- fita vertical de seda com recorte em cauda de andorinha -->
    <path
      d="M8.5 1.5h11v46l-5.5-5.2-5.5 5.2Z"
      :fill="`url(#${ribbonId})`"
      :stroke="palette.ribbonStroke"
      stroke-width="0.85"
      stroke-linejoin="round"
    />
    <!-- pesponto dourado nas laterais da fita -->
    <path
      d="M10.4 2.5v41.2M17.6 2.5v41.2"
      fill="none"
      :stroke="palette.thread"
      stroke-width="0.55"
      opacity="0.48"
    />
    <!-- sombra suave do selo sobre a fita -->
    <circle cx="14.5" cy="25.5" r="10.4" fill="rgba(20, 8, 2, 0.34)" />
    <!-- borda de cera moldada com relevo sutil -->
    <path
      d="M14 13.8c3.1-.1 6.1 1.2 8 3.4 2 2.2 2.8 5.2 2.2 8.1-.6 2.9-2.5 5.5-5.2 6.8-2.7 1.4-6 1.5-8.9.3-2.8-1.2-5-3.6-5.8-6.6-.7-3 .1-6.2 2-8.5 1.9-2.3 4.8-3.6 7.7-3.5Z"
      :fill="`url(#${waxOuterId})`"
      :stroke="palette.waxStroke"
      stroke-width="0.9"
    />
    <!-- anel interno em baixo-relevo -->
    <circle
      cx="14"
      cy="24.2"
      r="7.4"
      :fill="`url(#${waxInnerId})`"
      :stroke="palette.highlight"
      stroke-width="0.65"
      opacity="0.94"
    />
    <circle
      cx="14"
      cy="24.2"
      r="5.8"
      fill="none"
      :stroke="palette.waxStroke"
      stroke-width="0.55"
      opacity="0.55"
    />
    <!-- emblema gravado na cera (pena/folha ou escudo conforme urgência) -->
    <path
      v-if="tone === 'late'"
      d="M14 19.6 17.3 24.2 14 28.8 10.7 24.2Z"
      fill="none"
      :stroke="palette.highlight"
      stroke-width="1.05"
      opacity="0.88"
    />
    <path
      v-else-if="tone === 'soon'"
      d="M10.4 26.8c1-2.5 3.1-4.6 6.8-5.3-1.2 2.4-2.9 4.4-5.2 5.9l-1.6-.6Z"
      :fill="palette.highlight"
      opacity="0.84"
    />
    <path
      v-else
      d="M14 19.8l1.2 3.1 3.1 1.3-3.1 1.2-1.2 3.1-1.2-3.1-3.1-1.2 3.1-1.3Z"
      :fill="palette.highlight"
      opacity="0.8"
    />
    <!-- brilho especular superior na borda da cera -->
    <path
      d="M8.4 19.4c1.4-2 3.9-3.1 6.5-2.9"
      fill="none"
      stroke="#fff5dc"
      stroke-width="0.9"
      stroke-linecap="round"
      opacity="0.42"
    />
    <defs>
      <linearGradient :id="ribbonId" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" :stop-color="palette.ribbonEdge" />
        <stop offset="50%" :stop-color="palette.ribbonMid" />
        <stop offset="100%" :stop-color="palette.ribbonEdge" />
      </linearGradient>
      <radialGradient :id="waxOuterId" cx="34%" cy="28%" r="72%">
        <stop offset="0%" :stop-color="palette.waxBright" />
        <stop offset="54%" :stop-color="palette.waxMid" />
        <stop offset="100%" :stop-color="palette.waxDark" />
      </radialGradient>
      <radialGradient :id="waxInnerId" cx="38%" cy="32%" r="70%">
        <stop offset="0%" :stop-color="palette.waxMid" />
        <stop offset="72%" :stop-color="palette.waxDark" />
        <stop offset="100%" :stop-color="palette.waxDeep" />
      </radialGradient>
    </defs>
  </svg>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';

const props = withDefaults(
  defineProps<{ kind?: 'queue-seal' | 'late-seal'; tone?: 'late' | 'soon' | 'future' }>(),
  { kind: 'queue-seal', tone: 'future' },
);

const uid = useId();
const ribbonId = `seal-rib-${uid}`;
const waxOuterId = `seal-wax-o-${uid}`;
const waxInnerId = `seal-wax-i-${uid}`;

const PALETTES = {
  late: {
    ribbonEdge: '#6e110c',
    ribbonMid: '#b5281e',
    ribbonStroke: '#480805',
    thread: '#f6c89a',
    waxBright: '#e3493a',
    waxMid: '#a31b13',
    waxDark: '#690d08',
    waxDeep: '#4a0704',
    waxStroke: '#450805',
    highlight: '#f7b69e',
  },
  soon: {
    ribbonEdge: '#804d10',
    ribbonMid: '#cc8621',
    ribbonStroke: '#522f06',
    thread: '#fde5a6',
    waxBright: '#efb448',
    waxMid: '#ba7719',
    waxDark: '#7a490a',
    waxDeep: '#563105',
    waxStroke: '#543006',
    highlight: '#fce3a2',
  },
  future: {
    ribbonEdge: '#5b391e',
    ribbonMid: '#96653c',
    ribbonStroke: '#3b2210',
    thread: '#e8cfa6',
    waxBright: '#c7925b',
    waxMid: '#8e5c31',
    waxDark: '#5b3719',
    waxDeep: '#3d220d',
    waxStroke: '#3c220e',
    highlight: '#ebd1a8',
  },
} as const;

const palette = computed(() => PALETTES[props.tone]);
</script>

<style scoped>
.seal-svg {
  display: block;
  pointer-events: none;
}

.seal-svg.is-queue-seal {
  width: 26px;
  height: 46px;
}

.seal-svg.is-late-seal {
  width: 17px;
  height: 21px;
}
</style>
