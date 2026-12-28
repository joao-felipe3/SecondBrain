<!--
  Cena viva do topo do Mural no celular: a parede inteira do mural (`mural-room` em `scripts/phone-art.py`) com as
  mesmas chamas do computador sobre as tochas e velas pintadas, um halo curto em cada uma e brasas subindo.
-->
<template>
  <div class="mural-room" aria-hidden="true">
    <div class="room-stage">
      <img class="room-art" :src="ART_URL" alt="" decoding="async" />
      <span v-for="(f, k) in flames" :key="`light-${k}`" class="light" :style="f.light" />
      <div v-for="(f, k) in flames" :key="k" class="flame" :class="`is-${f.kind}`" :style="f.box">
        <div class="flame-glow" />
        <div class="fire-sprite" />
      </div>
      <span v-for="(e, k) in embers" :key="`ember-${k}`" class="ember" :style="e" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { MURAL_FLAMES, type MuralFlame } from '~/features/tasks/composables/useTasksScene';

const ART_URL = '/imagens/phone/mural-room.webp';
/** O recorte, em pixels da arte inteira */
const CUT = { x: 200, y: 0, w: 3750, h: 2010 };
const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
const left = (x: number) => pct((x - CUT.x) / CUT.w);
const top = (y: number) => pct((y - CUT.y) / CUT.h);

function place(f: MuralFlame, k: number) {
  const h = (f.base - f.top) / (90 / 96);
  const w = (h * 64) / 96;
  const reach = f.kind === 'candle' ? 330 : (f.base - f.top) * 2.2;
  const middle = (f.top + f.base) / 2;
  return {
    kind: f.kind,
    box: {
      left: left(f.x - w / 2),
      top: top(f.top),
      width: pct(w / CUT.w),
      '--flame-delay': `${(k * 0.37) % 1.1}s`,
    },
    light: {
      left: left(f.x - reach),
      top: top(middle - reach),
      width: pct((reach * 2) / CUT.w),
      animationDelay: `${-k * 0.9}s`,
    },
  };
}

const flames = MURAL_FLAMES.map(place);

/* brasas só das duas tochas grandes */
const embers = MURAL_FLAMES.filter((f) => f.torch === 'left' || f.torch === 'right').flatMap((f, side) =>
  [0, 1, 2].map((n) => ({
    left: left(f.x + (n - 1) * 45),
    top: top(f.top + 90 + n * 30),
    animationDelay: `${-(n * 1.15 + side * 0.6)}s`,
    animationDuration: `${3 + n * 0.7}s`,
  })),
);
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped>
.mural-room {
  position: absolute;
  /* começa abaixo do painel do herói, para ele não tapar a prateleira */
  inset: calc(52px + env(safe-area-inset-top, 0px)) 0 0;
  overflow: hidden;
  container-type: size;
  pointer-events: none;
}

/* o palco tem a proporção do recorte e cobre a faixa: chamas e luzes ficam presas à pintura */
.room-stage {
  position: absolute;
  top: 0;
  left: 50%;
  width: max(100cqw, 186.6cqh);
  aspect-ratio: 3750 / 2010;
  transform: translateX(-50%);
}

.room-art {
  display: block;
  width: 100%;
  height: 100%;
}

.flame {
  position: absolute;
  aspect-ratio: 64 / 96;
}

.flame .fire-sprite {
  animation-delay: var(--flame-delay, 0s);
}

.flame.is-candle .fire-sprite::before {
  background-image: url('~/assets/img/candle-spritesheet-16.png');
}

/* luz curta em volta das fontes: a parede mantém a própria cor */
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
    opacity: 0.6;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1.05);
  }
}

@keyframes ember-rise {
  0% {
    opacity: 0;
    transform: translate(0, 0);
  }
  15% {
    opacity: 0.95;
  }
  60% {
    transform: translate(7px, -34px);
  }
  100% {
    opacity: 0;
    transform: translate(-3px, -62px) scale(0.4);
  }
}
</style>
