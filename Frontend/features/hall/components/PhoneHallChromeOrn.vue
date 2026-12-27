<!--
  Molduras metálicas do HUD e da barra inferior no celular:
  - hud-wing: asa heráldica em bronze/ouro que flanqueia a placa do Herói
  - vigil-frame: amuleto octogonal em latão ao redor do olho da Vigília
  - bar-cradle: moldura barroca 360° em ouro forjado com asas e pontas cardeais para o medalhão central
  - bar-corner: cantoneira recortada em latão para os 4 cantos da barra inferior
-->
<template>
  <svg v-if="kind === 'hud-wing'" viewBox="0 0 18 42" class="chrome-svg is-hud-wing" aria-hidden="true">
    <path
      d="M17.5 4C11.5 3.6 5.4 6.6 2.2 11.4c4-.8 7.5.4 9.2 2.4-4.2.5-7.4 3-9.2 6.8 3.6-.3 6.8.9 8.6 2.8-3.8 1.2-6.5 3.8-7.4 7.4 3.4-.5 7.6 1.2 14.1 6.8"
      :fill="`url(#${plateId})`"
      :stroke="`url(#${goldId})`"
      stroke-width="1.35"
      stroke-linejoin="round"
    />
    <circle cx="12.6" cy="21" r="1.35" fill="#fae2a2" stroke="#4a280a" stroke-width="0.6" />
    <defs>
      <linearGradient :id="plateId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#694221" />
        <stop offset="100%" stop-color="#2c170b" />
      </linearGradient>
      <linearGradient :id="goldId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff0bc" />
        <stop offset="55%" stop-color="#cfa04c" />
        <stop offset="100%" stop-color="#7c4f19" />
      </linearGradient>
    </defs>
  </svg>

  <svg
    v-else-if="kind === 'vigil-frame'"
    viewBox="0 0 46 46"
    class="chrome-svg is-vigil-frame"
    aria-hidden="true"
  >
    <path
      d="M23 1.5 29 5.5l8.8 1.8 1.7 8.8 4 6.9-4 6.9-1.7 8.8-8.8 1.8-6 4-6-4-8.8-1.8-1.7-8.8-4-6.9 4-6.9 1.7-8.8L17 5.5Z"
      :fill="`url(#${plateId})`"
      :stroke="`url(#${goldId})`"
      stroke-width="1.5"
      stroke-linejoin="round"
    />
    <circle
      cx="23"
      cy="23"
      r="16.2"
      fill="rgba(16, 8, 3, 0.72)"
      :stroke="`url(#${goldId})`"
      stroke-width="1.3"
    />
    <circle cx="23" cy="23" r="13.5" fill="none" stroke="#f7dc92" stroke-width="0.55" opacity="0.45" />
    <defs>
      <linearGradient :id="plateId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#6a4321" />
        <stop offset="55%" stop-color="#3c2110" />
        <stop offset="100%" stop-color="#221107" />
      </linearGradient>
      <linearGradient :id="goldId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff0bc" />
        <stop offset="55%" stop-color="#d49e46" />
        <stop offset="100%" stop-color="#84541b" />
      </linearGradient>
    </defs>
  </svg>

  <svg
    v-else-if="kind === 'bar-cradle'"
    viewBox="0 0 136 76"
    class="chrome-svg is-bar-cradle"
    aria-hidden="true"
  >
    <!-- asas barrocas douradas deslizando sobre o friso superior da barra -->
    <path
      d="M40 24c-7-4.5-15-6.5-23-4.2-4.8 1.4-7.8 5.2-6 8.2 1.6 2.7 5.8 2.2 6.8-.4.8-2-.9-3.8-2.8-3.2M38 30c-9.5-1.2-17.8 1.6-25.5 6.8 6.4-.8 12.2.8 16.5 4.4-5.4 1.6-9 5.4-10.2 10.6 5.2-1.8 11.4-.4 18.2 4.2"
      :fill="`url(#${plateId})`"
      :stroke="`url(#${goldId})`"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <path
      d="M96 24c7-4.5 15-6.5 23-4.2 4.8 1.4 7.8 5.2 6 8.2-1.6 2.7-5.8 2.2-6.8-.4-.8-2 .9-3.8 2.8-3.2M98 30c9.5-1.2 17.8 1.6 25.5 6.8-6.4-.8-12.2.8-16.5 4.4 5.4 1.6 9 5.4 10.2 10.6-5.2-1.8-11.4-.4-18.2 4.2"
      :fill="`url(#${plateId})`"
      :stroke="`url(#${goldId})`"
      stroke-width="1.65"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <!-- filigranas inferiores abraçando a base do medalhão -->
    <path
      d="M44 54c2.4 6.2 7.5 10.5 14 12.5-3.2 2.2-7.4 1.8-9.2-.8-1.4-2-.4-4.8 1.8-5M92 54c-2.4 6.2-7.5 10.5-14 12.5 3.2 2.2 7.4 1.8 9.2-.8 1.4-2 .4-4.8-1.8-5"
      fill="none"
      :stroke="`url(#${goldId})`"
      stroke-width="1.5"
      stroke-linecap="round"
    />
    <!-- aro externo duplo em ouro esculpido -->
    <circle
      cx="68"
      cy="38"
      r="30.5"
      :fill="`url(#${plateId})`"
      :stroke="`url(#${goldId})`"
      stroke-width="2.1"
    />
    <circle cx="68" cy="38" r="27.2" fill="#260805" stroke="#4b290a" stroke-width="1.2" />
    <!-- 4 pontas cardeais em losango (coroa superior, base inferior e flancos) -->
    <polygon
      points="68,1.5 73.5,9.5 68,14 62.5,9.5"
      :fill="`url(#${goldId})`"
      stroke="#432308"
      stroke-width="0.9"
      stroke-linejoin="round"
    />
    <polygon
      points="68,74.5 73.2,66.5 68,62.2 62.8,66.5"
      :fill="`url(#${goldId})`"
      stroke="#432308"
      stroke-width="0.9"
      stroke-linejoin="round"
    />
    <polygon
      points="33.5,38 40.5,33.2 44,38 40.5,42.8"
      :fill="`url(#${goldId})`"
      stroke="#432308"
      stroke-width="0.85"
      stroke-linejoin="round"
    />
    <polygon
      points="102.5,38 95.5,33.2 92,38 95.5,42.8"
      :fill="`url(#${goldId})`"
      stroke="#432308"
      stroke-width="0.85"
      stroke-linejoin="round"
    />
    <!-- micro-rebites dourados nas asas -->
    <circle cx="29" cy="28" r="1.45" fill="#fff0bd" stroke="#4a280a" stroke-width="0.6" />
    <circle cx="107" cy="28" r="1.45" fill="#fff0bd" stroke="#4a280a" stroke-width="0.6" />
    <defs>
      <linearGradient :id="plateId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#6c431f" />
        <stop offset="52%" stop-color="#3f230f" />
        <stop offset="100%" stop-color="#211006" />
      </linearGradient>
      <linearGradient :id="goldId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff2c2" />
        <stop offset="48%" stop-color="#dca64e" />
        <stop offset="100%" stop-color="#87561b" />
      </linearGradient>
    </defs>
  </svg>

  <svg v-else viewBox="0 0 26 26" class="chrome-svg is-bar-corner" aria-hidden="true">
    <path
      d="M1 1h23.5c-3.8 2.4-6.2 4.8-7.4 7.6-2.5-.6-4.7.2-6 1.5-1.3 1.3-2.1 3.5-1.5 6C6.8 17.3 4.4 19.7 2 23.5V1Z"
      :fill="`url(#${goldId})`"
      stroke="#462609"
      stroke-width="1.15"
      stroke-linejoin="round"
    />
    <path
      d="M4.2 4.2h12.2c-2.6 2-4.6 4.4-5.4 6.2-1.8.8-4.2 2.8-6.2 5.4V4.2Z"
      fill="none"
      stroke="#fff0bd"
      stroke-width="0.75"
      opacity="0.72"
    />
    <circle cx="6.2" cy="6.2" r="1.45" fill="#fff1c2" stroke="#4e2b0a" stroke-width="0.65" />
    <defs>
      <linearGradient :id="goldId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f7dd98" />
        <stop offset="52%" stop-color="#c39142" />
        <stop offset="100%" stop-color="#764d1a" />
      </linearGradient>
    </defs>
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue';

defineProps<{ kind: 'hud-wing' | 'vigil-frame' | 'bar-cradle' | 'bar-corner' }>();

const uid = useId();
const plateId = `chrome-plate-${uid}`;
const goldId = `chrome-gold-${uid}`;
</script>

<style scoped>
.chrome-svg {
  display: block;
  pointer-events: none;
}

.chrome-svg.is-hud-wing {
  width: 16px;
  height: 38px;
}

.chrome-svg.is-vigil-frame {
  width: 44px;
  height: 44px;
}

.chrome-svg.is-bar-cradle {
  width: 128px;
  height: 72px;
}

.chrome-svg.is-bar-corner {
  width: 22px;
  height: 22px;
}
</style>
