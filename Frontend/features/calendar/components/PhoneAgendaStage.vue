<!--
  Cena viva do topo da Agenda no celular: o quadro de campanhas (`agenda-room` em `scripts/phone-art.py`) com as
  mesmas chamas da sala do computador sobre as tochas pintadas, um halo curto em cada uma e brasas subindo.
-->
<template>
  <div class="agenda-stage" aria-hidden="true">
    <div class="room-stage">
      <img class="room-art" :src="ART_URL" alt="" decoding="async" />
      <span v-for="(f, k) in flames" :key="`light-${k}`" class="light" :style="f.light" />
      <div v-for="(f, k) in flames" :key="k" class="flame is-torch" :style="f.box">
        <div class="flame-glow" />
        <div class="fire-sprite" />
      </div>
      <span v-for="(e, k) in embers" :key="`ember-${k}`" class="ember" :style="e" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { CALENDAR_FLAMES } from '~/features/calendar/composables/useCalendarScene';

const ART_URL = '/imagens/phone/agenda-room.webp';
/** O recorte, em pixels da arte inteira */
const CUT = { x: 696, y: 0, w: 2448, h: 1693 };
const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
const left = (x: number) => pct((x - CUT.x) / CUT.w);
const top = (y: number) => pct((y - CUT.y) / CUT.h);

const torches = CALENDAR_FLAMES.filter((f) => f.kind === 'torch');

const flames = torches.map((f, k) => {
  const h = (f.base - f.top) / (90 / 96);
  const w = (h * 64) / 96;
  const reach = (f.base - f.top) * 1.9;
  const middle = (f.top + f.base) / 2;
  return {
    box: {
      left: left(f.x - w / 2),
      top: top(f.top),
      width: pct(w / CUT.w),
      '--flame-delay': `${(k * 0.37).toFixed(2)}s`,
    },
    light: {
      left: left(f.x - reach),
      top: top(middle - reach),
      width: pct((reach * 2) / CUT.w),
      animationDelay: `${-k * 0.9}s`,
    },
  };
});

const embers = torches.flatMap((f, side) =>
  [0, 1, 2].map((n) => ({
    left: left(f.x + (n - 1) * 32),
    top: top(f.top + 60 + n * 22),
    animationDelay: `${-(n * 1.15 + side * 0.6)}s`,
    animationDuration: `${3 + n * 0.7}s`,
  })),
);
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped src="~/assets/css/scene-flame.css"></style>
<style scoped>
.agenda-stage {
  position: absolute;
  inset: 0 0 11px;
  overflow: hidden;
  container-type: size;
  pointer-events: none;
}

/* o pé escurece sob o nome da tela */
.agenda-stage::after {
  content: '';
  position: absolute;
  inset: 55% 0 0;
  background: linear-gradient(transparent, rgba(20, 9, 3, 0.88));
}

/* o palco tem a proporção do recorte e cobre a faixa: chamas e luzes ficam presas à pintura */
.room-stage {
  position: absolute;
  top: 0;
  left: 50%;
  width: max(100cqw, 144.6cqh);
  aspect-ratio: 2448 / 1693;
  transform: translateX(-50%);
}

.room-art {
  display: block;
  width: 100%;
  height: 100%;
}

/* luz curta em volta das tochas: a parede mantém a própria cor */
.light {
  position: absolute;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 170, 64, 0.5),
    rgba(255, 140, 40, 0.16) 42%,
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
    transform: translate(6px, -38px);
  }
}
</style>
