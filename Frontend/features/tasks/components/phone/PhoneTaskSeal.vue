<!-- Selo de cera orgânico em SVG (12 lóbulos de cera derretida, anel de sinete em baixo-relevo e fitas plissadas
     em V) mantendo `<span class="ph-seal">` com `sealClass` para preservar o contrato dos testes mobile. -->
<template>
  <span class="seal-svg-wrap" :class="`is-${tone}`" aria-hidden="true">
    <svg class="seal-art" viewBox="0 0 46 56">
      <defs>
        <linearGradient :id="ribId" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" :stop-color="p.ribDark" />
          <stop offset="48%" :stop-color="p.ribMid" />
          <stop offset="100%" :stop-color="p.ribDark" />
        </linearGradient>
        <radialGradient :id="waxId" cx="34%" cy="28%" r="72%">
          <stop offset="0%" :stop-color="p.bright" />
          <stop offset="56%" :stop-color="p.mid" />
          <stop offset="100%" :stop-color="p.dark" />
        </radialGradient>
        <radialGradient :id="ringId" cx="62%" cy="66%" r="68%">
          <stop offset="0%" :stop-color="p.mid" />
          <stop offset="72%" :stop-color="p.dark" />
          <stop offset="100%" :stop-color="p.deep" />
        </radialGradient>
      </defs>

      <!-- fitas de seda plissadas abrindo em V -->
      <path
        d="M15 26 7 53l7.5-5.2L19 54l3-26Z"
        :fill="`url(#${ribId})`"
        :stroke="p.stroke"
        stroke-width="0.9"
        stroke-linejoin="round"
      />
      <path
        d="M31 26l8 27-7.5-5.2L27 54l-3-26Z"
        :fill="`url(#${ribId})`"
        :stroke="p.stroke"
        stroke-width="0.9"
        stroke-linejoin="round"
      />
      <path
        d="M17.2 28.5 14.5 47.2M28.8 28.5l2.7 18.7"
        :stroke="p.deep"
        stroke-width="0.9"
        opacity="0.55"
        stroke-linecap="round"
      />
      <path
        d="M14.6 31 11.2 46M31.4 31l3.4 15"
        :stroke="p.rim"
        stroke-width="0.7"
        opacity="0.46"
        stroke-linecap="round"
      />

      <!-- sombra projetada sob o lacre -->
      <ellipse cx="23.5" cy="23.5" rx="18" ry="17.5" fill="rgba(22, 8, 2, 0.36)" />

      <!-- disco orgânico de cera derretida (12 lóbulos suaves) -->
      <path
        d="M23 2.6c2.6-.2 4.6 1.2 7 1.7 2.4.5 5-.2 6.8 1.5 1.8 1.7 1.8 4.4 3.1 6.5 1.3 2.1 3.1 3.9 2.9 6.5-.2 2.6-1.8 4.6-2.4 7-.6 2.4.1 5-1.7 6.8-1.7 1.8-4.4 1.7-6.5 3-2.1 1.2-3.9 3-6.5 2.9-2.6-.2-4.6-1.8-7-2.3-2.4-.5-5 .1-6.8-1.6-1.8-1.7-1.7-4.4-3-6.5-1.3-2.1-3-3.9-2.9-6.5.2-2.6 1.8-4.6 2.3-7 .5-2.4-.2-5 1.6-6.8 1.7-1.8 4.4-1.7 6.5-3 2.1-1.2 3.9-2.1 6.6-2.2Z"
        :fill="`url(#${waxId})`"
        :stroke="p.stroke"
        stroke-width="1"
      />

      <!-- sulco escuro de sinete + anel em baixo-relevo + realce especular -->
      <circle cx="23" cy="21" r="14.1" fill="none" stroke="rgba(20, 4, 2, 0.48)" stroke-width="1.2" />
      <circle
        cx="23"
        cy="21"
        r="13.1"
        :fill="`url(#${ringId})`"
        :stroke="p.rim"
        stroke-width="0.95"
        opacity="0.94"
      />
      <circle
        cx="23"
        cy="21"
        r="11.3"
        fill="none"
        :stroke="p.stroke"
        stroke-width="0.85"
        opacity="0.62"
      />
      <path
        d="M11.6 14.4c2.4-4.6 7.3-7.4 12.6-7.1"
        fill="none"
        stroke="#fff6e0"
        stroke-width="1.45"
        stroke-linecap="round"
        opacity="0.44"
      />
    </svg>

    <span class="ph-seal" :class="sealClass">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';

const props = withDefaults(
  defineProps<{
    label: string;
    sealClass?: string;
    tone: 'late' | 'soon' | 'future' | 'done' | 'commitment' | 'due';
  }>(),
  { sealClass: '' },
);

const uid = useId();
const ribId = `task-rib-${uid}`;
const waxId = `task-wax-${uid}`;
const ringId = `task-ring-${uid}`;

const PALETTES = {
  late: {
    bright: '#ea4636',
    mid: '#9e160e',
    dark: '#510603',
    deep: '#350201',
    stroke: '#380402',
    rim: '#f8b9a2',
    ribMid: '#ab1e15',
    ribDark: '#5c0a05',
  },
  soon: {
    bright: '#f05640',
    mid: '#b52419',
    dark: '#630c06',
    deep: '#420602',
    stroke: '#440703',
    rim: '#fac5ae',
    ribMid: '#bf2a1e',
    ribDark: '#6b0f09',
  },
  future: {
    bright: '#dd5946',
    mid: '#96271c',
    dark: '#4f0f09',
    deep: '#350804',
    stroke: '#380a05',
    rim: '#f1b9a6',
    ribMid: '#9f3024',
    ribDark: '#58140d',
  },
  done: {
    bright: '#58be84',
    mid: '#1d6c3e',
    dark: '#0b351c',
    deep: '#062412',
    stroke: '#072413',
    rim: '#bcead0',
    ribMid: '#237b48',
    ribDark: '#104425',
  },
  commitment: {
    bright: '#a470e8',
    mid: '#6333a3',
    dark: '#33155c',
    deep: '#210b3e',
    stroke: '#230d40',
    rim: '#dec8fa',
    ribMid: '#6f3cb3',
    ribDark: '#3c1a6b',
  },
  due: {
    bright: '#8ea4b2',
    mid: '#4e6370',
    dark: '#27343c',
    deep: '#182126',
    stroke: '#1b242a',
    rim: '#cde0eb',
    ribMid: '#586f7d',
    ribDark: '#2e3d46',
  },
} as const;

const p = computed(() => PALETTES[props.tone]);
</script>

<style scoped>
.seal-svg-wrap {
  position: relative;
  display: block;
  flex: none;
  width: 44px;
  height: 54px;
  filter: drop-shadow(0 2px 3px rgba(24, 10, 2, 0.28));
}

.seal-art {
  display: block;
  width: 44px;
  height: 54px;
  pointer-events: none;
}

.seal-svg-wrap .ph-seal {
  position: absolute;
  top: 3px;
  left: 3px;
  display: grid;
  place-items: center;
  width: 38px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: none;
  box-shadow: none;
  color: #fff6e4;
  font:
    700 0.84rem/1 Georgia,
    'Times New Roman',
    serif;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 2px rgba(18, 4, 2, 0.85);
  pointer-events: none;
}

.seal-svg-wrap .ph-seal::before {
  display: none;
}
</style>
