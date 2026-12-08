<template>
  <div :class="['orb', `orb--${tone}`, { 'is-still': still }]" aria-hidden="true">
    <span class="aura" />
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
      <span class="core" />
      <span class="glyph">{{ glyph }}</span>
    </div>
    <span class="floor" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { SKY_RUNES } from '~/features/projects/utils/constellationScene';

const props = defineProps<{ status: string; glyph: string; still?: boolean }>();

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
.core {
  position: absolute;
  top: -36px;
  left: -36px;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: radial-gradient(
    circle at 34% 30%,
    #fff 0%,
    rgb(var(--light)) 22%,
    #6d28d9 62%,
    #1e1046 100%
  );
  box-shadow:
    0 0 24px 6px rgba(var(--light), 0.65),
    inset -8px -10px 18px rgba(10, 4, 30, 0.7);
}
.glyph {
  position: absolute;
  top: -20px;
  left: -30px;
  width: 60px;
  line-height: 40px;
  font-size: 1.9rem;
  text-align: center;
  text-shadow: 0 0 16px rgba(var(--light), 1);
  transform: translateZ(40px);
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
