<template>
  <div :class="['orb', `orb--${tone}`, { 'is-still': still }]" aria-hidden="true">
    <span class="aura" />
    <!-- coroa de raios atrás do núcleo -->
    <span class="corona" />
    <span class="corona corona--fine" />
    <div class="stage">
      <!-- três anéis de runas, cada um girando num eixo -->
      <div
        v-for="ring in RINGS"
        :key="ring.id"
        class="ring"
        :style="{
          '--tx': `${ring.tiltX}deg`,
          '--ty': `${ring.tiltY}deg`,
          '--r': `${ring.radius}px`,
          '--speed': ring.speed,
          animationDirection: ring.reverse ? 'reverse' : 'normal',
        }"
      >
        <span class="band" />
        <span
          v-for="(rune, i) in ring.runes"
          :key="i"
          class="orb-rune"
          :style="{ '--a': `${(i / ring.runes.length) * 360}deg` }"
          >{{ rune }}</span
        >
        <span class="satellite" />
      </div>
      <!-- o núcleo: plasma girando dentro de uma esfera de vidro -->
      <span class="core">
        <span class="plasma" />
        <span class="plasma plasma--counter" />
        <span class="heart" />
        <span class="glass" />
      </span>
      <!-- o selo diz o estado: estrela trabalhando, brilho quando pronto, alerta quando parou -->
      <svg :class="['sigil', `sigil--${tone}`]" viewBox="-50 -50 100 100">
        <template v-if="tone === 'running'">
          <circle r="30" class="sigil-ring" />
          <path class="sigil-line" d="M0-30 26 15H-26Z M0 30-26-15H26Z" />
          <circle r="6" class="sigil-fill" />
        </template>
        <template v-else-if="tone === 'ready'">
          <path
            class="sigil-fill"
            d="M0-42C4-12 12-4 42 0 12 4 4 12 0 42-4 12-12 4-42 0-12-4-4-12 0-42Z"
          />
          <path class="sigil-line" d="M-18-18 18 18M18-18-18 18" />
        </template>
        <template v-else>
          <path class="sigil-line" d="M0-34 32 22H-32Z" />
          <path class="sigil-fill" d="M-4-16H4L2 6H-2Z M-4 11H4V19H-4Z" />
        </template>
      </svg>
    </div>
    <span class="floor" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { SKY_RUNES } from '~/features/projects/utils/constellationScene';

const props = defineProps<{ status: string; still?: boolean }>();

const RUNES = Array.from(SKY_RUNES);
const RINGS = [
  { id: 'outer', radius: 114, tiltX: 74, tiltY: 0, speed: 1, reverse: false, runes: RUNES },
  {
    id: 'middle',
    radius: 92,
    tiltX: 64,
    tiltY: 58,
    speed: 0.72,
    reverse: true,
    runes: RUNES.slice(0, 12),
  },
  {
    id: 'inner',
    radius: 72,
    tiltX: 66,
    tiltY: -56,
    speed: 0.55,
    reverse: false,
    runes: RUNES.slice(4, 14),
  },
];

const tone = computed(() => {
  if (props.status === 'running') return 'running';
  if (props.status === 'ready' || props.status === 'approved') return 'ready';
  return 'stopped';
});
</script>

<style scoped>
.orb {
  --light: 103, 232, 249;
  --turn: 9s;
  position: relative;
  width: 270px;
  height: 236px;
  perspective: 720px;
}
.orb--ready {
  --light: 250, 204, 21;
  --turn: 20s;
  animation: flare 1.6s ease-out 1;
}
.orb--stopped {
  --light: 251, 146, 60;
}
.aura {
  position: absolute;
  inset: 18% 22%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(var(--light), 0.6),
    rgba(167, 139, 250, 0.28) 48%,
    transparent 72%
  );
  filter: blur(14px);
  animation: breathe 3s ease-in-out infinite;
}
.stage {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
  transform-style: preserve-3d;
}
.ring {
  position: absolute;
  top: 0;
  left: 0;
  transform-style: preserve-3d;
  transform: rotateX(var(--tx)) rotateY(var(--ty)) rotateZ(0deg);
  animation: orbit calc(var(--turn) * var(--speed)) linear infinite;
}
.band {
  position: absolute;
  top: calc(var(--r) * -1);
  left: calc(var(--r) * -1);
  width: calc(var(--r) * 2);
  height: calc(var(--r) * 2);
  border-radius: 50%;
  border: 2px solid rgba(250, 204, 21, 0.8);
  box-shadow:
    0 0 12px rgba(var(--light), 0.8),
    inset 0 0 12px rgba(var(--light), 0.6);
}
/* as runas ficam de pé sobre o anel, como uma cinta em volta do núcleo */
.orb-rune {
  position: absolute;
  top: -12px;
  left: -10px;
  width: 20px;
  height: 24px;
  font-size: 19px;
  line-height: 24px;
  text-align: center;
  font-weight: 700;
  color: #fff3c4;
  text-shadow:
    0 0 6px rgba(var(--light), 1),
    0 0 14px rgba(var(--light), 0.8);
  transform: rotate(var(--a)) translateY(calc(var(--r) * -1)) rotateX(-90deg);
}
.satellite {
  position: absolute;
  top: -4px;
  left: -4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #fff;
  box-shadow:
    0 0 8px 3px rgba(var(--light), 0.95),
    0 0 20px 8px rgba(var(--light), 0.45);
  transform: rotate(40deg) translateY(calc(var(--r) * -1));
}
.corona {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 190px;
  height: 190px;
  margin: -95px 0 0 -95px;
  border-radius: 50%;
  background: repeating-conic-gradient(
    from 0deg,
    rgba(var(--light), 0.55) 0deg 3deg,
    transparent 7deg 30deg
  );
  -webkit-mask: radial-gradient(circle, #000 20%, transparent 68%);
  mask: radial-gradient(circle, #000 20%, transparent 68%);
  animation: swirl 24s linear infinite;
}
.corona--fine {
  background: repeating-conic-gradient(
    from 6deg,
    rgba(196, 181, 253, 0.45) 0deg 1deg,
    transparent 3deg 15deg
  );
  animation: swirl 36s linear infinite reverse;
}
.core {
  position: absolute;
  top: -42px;
  left: -42px;
  width: 84px;
  height: 84px;
  overflow: hidden;
  border-radius: 50%;
  background: #12082e;
  box-shadow:
    0 0 18px 4px rgba(var(--light), 0.75),
    0 0 48px 16px rgba(var(--light), 0.28);
}
.plasma {
  position: absolute;
  inset: -20%;
  background: conic-gradient(
    from 0deg,
    transparent,
    rgba(var(--light), 0.95) 18%,
    transparent 34%,
    #7c3aed 52%,
    transparent 66%,
    rgba(var(--light), 0.7) 82%,
    transparent
  );
  filter: blur(7px);
  animation: swirl 3.4s linear infinite;
}
.plasma--counter {
  inset: 2%;
  background: conic-gradient(
    from 140deg,
    transparent,
    #c026d3 20%,
    transparent 40%,
    rgba(var(--light), 0.85) 65%,
    transparent 85%
  );
  mix-blend-mode: screen;
  animation: swirl 2.2s linear infinite reverse;
}
.heart {
  position: absolute;
  inset: 24%;
  border-radius: 50%;
  background: radial-gradient(circle, #fff 0%, rgba(var(--light), 0.9) 35%, transparent 72%);
  animation: breathe 1.8s ease-in-out infinite;
}
.glass {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background:
    radial-gradient(ellipse 34% 22% at 34% 24%, rgba(255, 255, 255, 0.85), transparent 100%),
    radial-gradient(circle, transparent 52%, rgba(8, 3, 26, 0.7) 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.35);
}
.sigil {
  position: absolute;
  top: -32px;
  left: -32px;
  width: 64px;
  height: 64px;
  overflow: visible;
  transform: translateZ(44px);
  filter: drop-shadow(0 0 4px rgba(var(--light), 1)) drop-shadow(0 0 10px rgba(var(--light), 0.8));
}
.sigil-ring,
.sigil-line {
  fill: none;
  stroke: #fffbe6;
  stroke-width: 2.4;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.sigil-fill {
  fill: #fffbe6;
}
.sigil--running {
  animation: sigil-turn 7s linear infinite;
}
/* a luz que o orbe projeta no chão */
.floor {
  position: absolute;
  left: 18%;
  right: 18%;
  bottom: 0;
  height: 20px;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(var(--light), 0.55), transparent 70%);
  animation: breathe 3s ease-in-out infinite;
}
.orb--stopped .plasma,
.orb--stopped .corona,
.orb--stopped .ring {
  animation-play-state: paused;
}
.is-still,
.is-still * {
  animation-play-state: paused !important;
}
.is-still.orb--ready {
  animation: none;
}
@keyframes orbit {
  to {
    transform: rotateX(var(--tx)) rotateY(var(--ty)) rotateZ(360deg);
  }
}
@keyframes swirl {
  to {
    transform: rotate(360deg);
  }
}
@keyframes sigil-turn {
  from {
    transform: translateZ(44px) rotate(0deg);
  }
  to {
    transform: translateZ(44px) rotate(360deg);
  }
}
@keyframes breathe {
  0%,
  100% {
    transform: scale(0.9);
    opacity: 0.7;
  }
  50% {
    transform: scale(1.12);
    opacity: 1;
  }
}
@keyframes flare {
  0% {
    transform: scale(0.82);
  }
  60% {
    transform: scale(1.08);
  }
  100% {
    transform: scale(1);
  }
}
</style>
