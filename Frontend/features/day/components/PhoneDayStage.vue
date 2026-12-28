<!--
  Cena viva do topo do Gabinete no celular: a sala (`day-room` em `scripts/phone-art.py`) com as mesmas chamas do
  computador sobre a tocha e o braseiro pintados, um halo curto e brasas subindo.
-->
<template>
  <div class="day-stage" aria-hidden="true">
    <div class="room-stage">
      <img class="room-art" :src="ART_URL" alt="" decoding="async" />
      <span v-for="(f, k) in lights" :key="`light-${k}`" class="light" :style="f" />
      <div v-for="(f, k) in flames" :key="k" class="flame" :class="`is-${f.kind}`" :style="f.box">
        <div class="flame-glow" />
        <div class="fire-sprite" />
      </div>
      <span v-for="(e, k) in embers" :key="`ember-${k}`" class="ember" :style="e" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { LibraryFlame } from '~/composables/scene/useLibraryScene';
import { DAY_FLAMES } from '~/features/day/composables/useDayScene';

const ART_URL = '/imagens/phone/day-room.webp';
/** O recorte, em pixels da arte inteira */
const CUT = { x: 427, y: 600, w: 2983, h: 1420 };
const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
const left = (x: number) => pct((x - CUT.x) / CUT.w);
const top = (y: number) => pct((y - CUT.y) / CUT.h);

const inside = DAY_FLAMES.filter((f) => f.x > CUT.x && f.x < CUT.x + CUT.w && f.top > CUT.y);

const flames = inside.map((f: LibraryFlame, k) => {
  const h = (f.base - f.top) / (90 / 96);
  const w = (h * 64) / 96;
  return {
    kind: f.kind,
    box: {
      left: left(f.x - w / 2),
      top: top(f.top),
      width: pct(w / CUT.w),
      '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s`,
    },
  };
});

/** um halo por fonte: a tocha e o braseiro (as três chamas dele dividem o mesmo) */
const SOURCES = [
  { x: 818, y: 990, reach: 380 },
  { x: 3015, y: 1470, reach: 440 },
];
const lights = SOURCES.map((s, k) => ({
  left: left(s.x - s.reach),
  top: top(s.y - s.reach),
  width: pct((s.reach * 2) / CUT.w),
  animationDelay: `${-k * 0.9}s`,
}));

const embers = [
  { x: 818, y: 960 },
  { x: 3015, y: 1400 },
].flatMap((source, side) =>
  [0, 1, 2].map((n) => ({
    left: left(source.x + (n - 1) * 40),
    top: top(source.y + n * 25),
    animationDelay: `${-(n * 1.15 + side * 0.6)}s`,
    animationDuration: `${3 + n * 0.7}s`,
  })),
);
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped src="~/assets/css/scene-flame.css"></style>
<style scoped>
.day-stage {
  position: absolute;
  inset: 0 0 11px;
  overflow: hidden;
  container-type: size;
  pointer-events: none;
}

/* o pé escurece sob o nome do dia */
.day-stage::after {
  content: '';
  position: absolute;
  inset: 58% 0 0;
  background: linear-gradient(transparent, rgba(20, 9, 3, 0.86));
}

/* o palco tem a proporção do recorte e cobre a faixa: chamas e luzes ficam presas à pintura */
.room-stage {
  position: absolute;
  top: 0;
  left: 50%;
  width: max(100cqw, 210cqh);
  aspect-ratio: 2983 / 1420;
  transform: translateX(-50%);
}

.room-art {
  display: block;
  width: 100%;
  height: 100%;
}

.light {
  position: absolute;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 170, 64, 0.45),
    rgba(255, 140, 40, 0.14) 42%,
    transparent 70%
  );
  mix-blend-mode: screen;
  animation: room-breathe 3.4s ease-in-out infinite alternate;
}

.ember {
  position: absolute;
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #ffd27a;
  box-shadow: 0 0 5px 2px rgba(255, 140, 40, 0.8);
  opacity: 0;
  animation: ember-rise 3.2s linear infinite;
}

@keyframes room-breathe {
  from {
    opacity: 0.65;
  }
  to {
    opacity: 1;
  }
}

@keyframes ember-rise {
  0% {
    opacity: 0;
    transform: translate(0, 0);
  }
  20% {
    opacity: 0.9;
  }
  100% {
    opacity: 0;
    transform: translate(6px, -34px);
  }
}
</style>
