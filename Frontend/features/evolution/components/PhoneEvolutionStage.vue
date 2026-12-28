<!--
  Topo da Evolução no celular: a oficina (`evolution-room` em `scripts/phone-art.py`) com o título na placa pendurada,
  as chamas do computador sobre as tochas e a vela, e um desenho de giz na lousa. O giz é só enfeite, não são dados.
-->
<template>
  <header class="evo-top">
    <div class="room-stage">
      <img class="room-art" :src="ART_URL" alt="" decoding="async" />
      <svg class="chalk" viewBox="0 0 196 96" aria-hidden="true">
        <path d="M22 74V14M22 74H128M19 18l3-5 3 5M123 71l5 3-5 3" />
        <path class="bold" d="M28 66L46 56L62 60L80 42L96 46L120 22M112 22h9v9" />
        <g class="dots">
          <circle v-for="[x, y] in DOTS" :key="x" :cx="x" :cy="y" r="2" />
        </g>
        <path class="faint" d="M28 46H120" />
        <circle cx="160" cy="34" r="17" />
        <path d="M160 17V34l12 12M160 34h-17" />
        <path d="M150 60h20M150 82h20M152 60c0 11 16 9 16 22M168 60c0 11-16 9-16 22" />
        <path
          d="M38 24l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6zM183 62l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"
        />
      </svg>
      <div v-for="(f, k) in flames" :key="k" class="flame" :class="`is-${f.kind}`" :style="f.box">
        <div class="flame-glow" />
        <div class="fire-sprite" />
      </div>
      <h1>Evolução</h1>
    </div>
  </header>
</template>

<script setup lang="ts">
import { EVOLUTION_FLAMES } from '~/features/evolution/composables/useEvolutionScene';

const ART_URL = '/imagens/phone/evolution-room.webp';
/** O recorte, em pixels da arte inteira */
const CUT = { x: 390, y: 30, w: 3060, h: 1557 };
const DOTS = [
  [28, 66],
  [46, 56],
  [62, 60],
  [80, 42],
  [96, 46],
] as const;
const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

const flames = EVOLUTION_FLAMES.map((f, k) => {
  const h = (f.base - f.top) / (90 / 96);
  const w = (h * 64) / 96;
  return {
    kind: f.kind,
    box: {
      left: pct((f.x - w / 2 - CUT.x) / CUT.w),
      top: pct((f.top - CUT.y) / CUT.h),
      width: pct(w / CUT.w),
      '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s`,
    },
  };
});
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped src="~/assets/css/scene-flame.css"></style>
<style scoped>
.evo-top {
  position: relative;
  overflow: hidden;
  background: #1a120d;
}

/* o palco tem a proporção do recorte: chamas, giz e título ficam presos à pintura */
.room-stage {
  position: relative;
  width: 100%;
  aspect-ratio: 3060 / 1557;
  container-type: inline-size;
}

.room-art {
  display: block;
  width: 100%;
  height: 100%;
}

/* o pé escurece onde a bandeja de abas encosta */
.evo-top::after {
  content: '';
  position: absolute;
  inset: 72% 0 0;
  background: linear-gradient(transparent, rgba(28, 14, 6, 0.85));
  pointer-events: none;
}

h1 {
  position: absolute;
  top: 17.3%;
  left: 0;
  right: 0;
  margin: 0;
  text-align: center;
  color: #fff0cc;
  font: 400 5.4cqw/1.25 var(--font-guild-title);
  text-shadow:
    0 1px 2px #2a1204,
    0 0 3px #2a1204;
}

.chalk {
  position: absolute;
  top: 36%;
  left: 25.5%;
  width: 49%;
  fill: none;
  stroke: #e9e2d0;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.62;
}

.chalk .bold {
  stroke-width: 1.8;
}

.chalk .dots {
  fill: #e9e2d0;
}

.chalk .faint {
  stroke-dasharray: 3 5;
  opacity: 0.6;
}

/* celular deitado: a faixa corta o pé da sala */
@media (max-height: 500px) {
  .room-stage {
    width: 66%;
    margin: 0 auto;
  }
}
</style>
