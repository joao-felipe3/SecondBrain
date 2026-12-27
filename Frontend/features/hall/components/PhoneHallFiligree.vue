<!--
  Ornamentos vetoriais heráldicos do Saguão mobile:
  - book-corner: cantoneira de latão rebitada com voluta interna (capa do grimório e placa de madeira)
  - grimoire-clasp: brasão central em ouro forjado com volutas laterais e seta de Contemplação
  - page-corner: filigrana botânica sutil nos cantos internos do pergaminho
  - section-scroll: ornamento caligráfico junto aos títulos de seção
  - focus-cap / focus-crest: acabamentos em ouro e rubi do botão Iniciar Foco
-->
<template>
  <svg v-if="kind === 'focus-cap'" viewBox="0 0 36 46" class="orn-svg is-focus-cap" aria-hidden="true">
    <path
      d="M36 1.2H16.4L1.4 23l15 21.8H36"
      fill="none"
      :stroke="`url(#${goldVertId})`"
      stroke-width="2.4"
      stroke-linejoin="miter"
    />
    <path d="M36 3.5H17.6L4.2 23l13.4 19.5H36" fill="none" stroke="#3b0905" stroke-width="1.15" />
    <path
      d="M36 5.6H18.9L7.1 23l11.8 17.4H36"
      fill="none"
      stroke="#f6dc96"
      stroke-width="0.9"
      opacity="0.86"
    />
    <path
      d="M19.2 5.6c2.8 0 4.8 1.5 4.8 3.4 0 1.4-1.2 2.4-2.5 2.1-1.1-.2-1.5-1.3-.9-2.1"
      fill="none"
      stroke="#f7dc92"
      stroke-width="1"
      stroke-linecap="round"
      opacity="0.9"
    />
    <path
      d="M19.2 40.4c2.8 0 4.8-1.5 4.8-3.4 0-1.4-1.2-2.4-2.5-2.1-1.1.2-1.5 1.3-.9 2.1"
      fill="none"
      stroke="#f7dc92"
      stroke-width="1"
      stroke-linecap="round"
      opacity="0.9"
    />
    <circle cx="17.2" cy="5.6" r="1.35" fill="#fff0bd" stroke="#5c3610" stroke-width="0.65" />
    <circle cx="17.2" cy="40.4" r="1.35" fill="#fff0bd" stroke="#5c3610" stroke-width="0.65" />
    <polygon
      points="12.2,17.2 18,23 12.2,28.8 6.4,23"
      :fill="`url(#${goldDiagId})`"
      stroke="#4a280a"
      stroke-width="0.85"
    />
    <polygon
      points="12.2,19.6 15.6,23 12.2,26.4 8.8,23"
      :fill="`url(#${rubyGemId})`"
      stroke="#fce4a6"
      stroke-width="0.55"
    />
    <polygon points="12.2,20.4 13.8,22.1 12.2,22.9 10.6,22.1" fill="#fff6dc" opacity="0.8" />
    <polygon points="21.2,21.4 23.3,23 21.2,24.6 19.5,23" fill="#f7dc92" opacity="0.92" />
    <circle cx="25.8" cy="23" r="0.9" fill="#f5d588" opacity="0.72" />
    <defs>
      <linearGradient :id="goldVertId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff0bc" />
        <stop offset="46%" stop-color="#dca64e" />
        <stop offset="78%" stop-color="#966220" />
        <stop offset="100%" stop-color="#ce9942" />
      </linearGradient>
      <linearGradient :id="goldDiagId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff2c4" />
        <stop offset="52%" stop-color="#d8a24a" />
        <stop offset="100%" stop-color="#87571a" />
      </linearGradient>
      <radialGradient :id="rubyGemId" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#ff8a70" />
        <stop offset="48%" stop-color="#c92718" />
        <stop offset="100%" stop-color="#5d0a05" />
      </radialGradient>
    </defs>
  </svg>

  <svg
    v-else-if="kind === 'focus-crest'"
    viewBox="0 0 44 10"
    class="orn-svg is-focus-crest"
    aria-hidden="true"
  >
    <path
      d="M2 5h12.5c2 0 3.2-1.8 4.8-2.6M42 5H29.5c-2 0-3.2-1.8-4.8-2.6"
      fill="none"
      stroke="#f5da92"
      stroke-width="0.95"
      stroke-linecap="round"
      opacity="0.88"
    />
    <polygon
      points="22,1.2 26,5 22,8.8 18,5"
      :fill="`url(#${goldDiagId})`"
      stroke="#4b290a"
      stroke-width="0.7"
    />
    <polygon points="22,2.9 23.9,5 22,7.1 20.1,5" fill="#fff4cf" opacity="0.86" />
    <circle cx="13.5" cy="5" r="0.95" fill="#f7dd9a" />
    <circle cx="30.5" cy="5" r="0.95" fill="#f7dd9a" />
    <defs>
      <linearGradient :id="goldDiagId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff0bc" />
        <stop offset="55%" stop-color="#d49e46" />
        <stop offset="100%" stop-color="#8a5a1d" />
      </linearGradient>
    </defs>
  </svg>

  <svg
    v-else-if="kind === 'grimoire-clasp'"
    viewBox="0 0 132 30"
    class="orn-svg is-grimoire-clasp"
    aria-hidden="true"
  >
    <!-- volutas douradas abrindo para os dois lados sobre a borda superior do grimório -->
    <path
      d="M52 17c-6.5-5.5-15-9.5-24-8-5 .8-8.2 4.6-6.2 7.5 1.6 2.4 5.8 1.8 6.4-1 .5-2.1-1.3-3.4-3-2.6M26 17c-7.5 0-14 2.2-22 3.2"
      fill="none"
      :stroke="`url(#${goldVertId})`"
      stroke-width="2.1"
      stroke-linecap="round"
    />
    <path
      d="M80 17c6.5-5.5 15-9.5 24-8 5 .8 8.2 4.6 6.2 7.5-1.6 2.4-5.8 1.8-6.4-1-.5-2.1 1.3-3.4 3-2.6M106 17c7.5 0 14 2.2 22 3.2"
      fill="none"
      :stroke="`url(#${goldVertId})`"
      stroke-width="2.1"
      stroke-linecap="round"
    />
    <!-- filigranas secundárias de apoio -->
    <path
      d="M53 19.5c-4.5-3.4-10.5-5.8-16.5-5.1M79 19.5c4.5-3.4 10.5-5.8 16.5-5.1"
      fill="none"
      stroke="#53310d"
      stroke-width="1"
      stroke-linecap="round"
      opacity="0.7"
    />
    <!-- escudo heráldico central em bronze e ouro -->
    <path
      d="M55 5.2 66 2l11 3.2v9.4c0 6.2-4.6 10.2-11 13.2-6.4-3-11-7-11-13.2Z"
      :fill="`url(#${plateId})`"
      :stroke="`url(#${goldVertId})`"
      stroke-width="1.8"
      stroke-linejoin="round"
    />
    <path
      d="M58.4 7.5 66 5.3l7.6 2.2v6.8c0 4.3-3 7.3-7.6 9.6-4.6-2.3-7.6-5.3-7.6-9.6Z"
      fill="none"
      stroke="#f9e2a4"
      stroke-width="0.75"
      opacity="0.66"
    />
    <circle cx="51" cy="17.5" r="1.5" fill="#fbe2a2" stroke="#4d2c0b" stroke-width="0.65" />
    <circle cx="81" cy="17.5" r="1.5" fill="#fbe2a2" stroke="#4d2c0b" stroke-width="0.65" />
    <g class="clasp-chevron">
      <path
        d="M61.6 12.2 66 16.6l4.4-4.4"
        fill="none"
        stroke="#fff3c8"
        stroke-width="1.9"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </g>
    <defs>
      <linearGradient :id="plateId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#7c5228" />
        <stop offset="50%" stop-color="#4e2d14" />
        <stop offset="100%" stop-color="#2c1709" />
      </linearGradient>
      <linearGradient :id="goldVertId" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff2c2" />
        <stop offset="52%" stop-color="#d8a24a" />
        <stop offset="100%" stop-color="#87571a" />
      </linearGradient>
    </defs>
  </svg>

  <svg
    v-else-if="kind === 'section-scroll'"
    viewBox="0 0 28 10"
    class="orn-svg is-section-scroll"
    aria-hidden="true"
  >
    <path
      d="M1 5.2c3.5 0 4.8-3 7.6-3 2 0 3.2 1.2 3.2 2.6 0 1.4-1.1 2.4-2.4 2.2-1-.2-1.4-1-.9-1.7M12.5 5.2c3.2 0 5.4 2.4 8.5 1.8 2.4-.4 4.2-1.8 6-1.8"
      fill="none"
      stroke="currentColor"
      stroke-width="1.05"
      stroke-linecap="round"
    />
    <circle cx="15.2" cy="5.2" r="1.05" fill="currentColor" opacity="0.72" />
  </svg>

  <svg
    v-else-if="kind === 'page-corner'"
    viewBox="0 0 26 26"
    class="orn-svg is-page-corner"
    aria-hidden="true"
  >
    <path
      d="M1.5 24V7.5C1.5 4.2 4.2 1.5 7.5 1.5H24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.15"
      stroke-linecap="round"
    />
    <path
      d="M4.5 15.5c0-5 2.5-8.5 6.8-9.5-2.6 2-3.8 4.4-4 7.2M15.5 4.5c-5 0-8.5 2.5-9.5 6.8 2-2.6 4.4-3.8 7.2-4"
      fill="none"
      stroke="currentColor"
      stroke-width="0.9"
      stroke-linecap="round"
      opacity="0.76"
    />
    <circle cx="5.2" cy="5.2" r="1.25" fill="currentColor" opacity="0.65" />
  </svg>

  <svg v-else viewBox="0 0 28 28" class="orn-svg is-book-corner" aria-hidden="true">
    <path
      d="M1 1h25l-4 5H10L6 10v12l-5 4V1Z"
      :fill="`url(#${goldDiagId})`"
      stroke="#4b2f10"
      stroke-width="1.2"
      stroke-linejoin="round"
    />
    <path
      d="M5 5h14l-2.2 2.4H8.8L7.4 8.8v8.4L5 19.4V5Z"
      fill="none"
      stroke="#fce4a6"
      stroke-width="0.85"
      opacity="0.72"
    />
    <circle cx="5.5" cy="5.5" r="1.45" fill="#fff0bd" stroke="#5a3812" stroke-width="0.7" />
    <circle cx="17.5" cy="3.8" r="1.15" fill="#fbe0a0" stroke="#5a3812" stroke-width="0.6" />
    <circle cx="3.8" cy="17.5" r="1.15" fill="#fbe0a0" stroke="#5a3812" stroke-width="0.6" />
    <defs>
      <linearGradient :id="goldDiagId" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f6da94" />
        <stop offset="52%" stop-color="#c29244" />
        <stop offset="100%" stop-color="#764f1c" />
      </linearGradient>
    </defs>
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue';

withDefaults(
  defineProps<{
    kind?:
      'book-corner' | 'focus-cap' | 'focus-crest' | 'grimoire-clasp' | 'section-scroll' | 'page-corner';
  }>(),
  { kind: 'book-corner' },
);

const uid = useId();
const plateId = `orn-plate-${uid}`;
const goldVertId = `orn-gold-v-${uid}`;
const goldDiagId = `orn-gold-d-${uid}`;
const rubyGemId = `orn-ruby-${uid}`;
</script>

<style scoped>
.orn-svg {
  display: block;
  pointer-events: none;
}

.orn-svg.is-book-corner {
  width: 24px;
  height: 24px;
}

.orn-svg.is-focus-cap {
  width: 36px;
  height: 46px;
}

.orn-svg.is-focus-crest {
  width: 44px;
  height: 10px;
}

.orn-svg.is-grimoire-clasp {
  width: 132px;
  height: 30px;
}

.orn-svg.is-grimoire-clasp .clasp-chevron {
  transform-origin: 66px 14.4px;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.orn-svg.is-section-scroll {
  width: 26px;
  height: 10px;
}

.orn-svg.is-page-corner {
  width: 24px;
  height: 24px;
}
</style>
