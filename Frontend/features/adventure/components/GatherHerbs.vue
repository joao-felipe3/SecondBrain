<template>
  <!-- As ervas de mana do chão da floresta (só encenação, ver useGatherDirector): cada uma brilha e ilumina o
       chão ao redor; ao ser colhida solta um brilho e brota de novo. -->
  <div class="gh-layer" aria-hidden="true" :style="layerStyle">
    <span v-for="spot in spots" :key="spot.id" class="gh-spot" :style="place(spot.dx, spot.dy)">
      <span class="gh-glow" :class="`is-stage-${spot.stage}`" />
      <span
        :key="`${spot.id}-${spot.stage}`"
        class="gh-herb"
        :class="`is-stage-${spot.stage}`"
        :style="{ backgroundImage: `url(${SPRITES[spot.stage]})` }"
      />
      <template v-if="spot.stage === 2">
        <i
          v-for="n in 3"
          :key="n"
          class="gh-mote"
          :style="{ animationDelay: `${-(spot.id + n) * 0.7}s` }"
        />
      </template>
    </span>
    <span
      v-if="picked"
      :key="`colheita-${picked.n}`"
      class="gh-burst"
      :style="place(burstAt.dx, burstAt.dy)"
    >
      <i v-for="n in 8" :key="n" :style="{ '--n': n }" />
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { HerbSpot, HerbStage } from '~/features/adventure/composables/useGatherDirector';

const props = defineProps<{
  spots: HerbSpot[];
  /** onde o herói fica parado, em px da cena */
  stand: [number, number];
  /** px de tela por px da cena */
  zoom: number;
  /** px de tela por px de arte do sprite da erva */
  unit: number;
  /** o quanto o chão andou para trás, em px da cena, e em quanto tempo (a câmera segue o herói) */
  shift?: number;
  shiftMs?: number;
  picked: { n: number; spot: number } | null;
}>();

const SPRITES: Record<HerbStage, string> = {
  0: '/sprites/adventure/erva-pintada-tufo.png',
  1: '/sprites/adventure/erva-pintada-broto.png',
  2: '/sprites/adventure/erva-pintada.png',
};
/** a erva pintada é lisa, como a floresta: ocupa este tanto, em px de arte do herói */
const HERB = { width: 44, height: 35 };

const layerStyle = computed(() => ({
  transform: `translateX(${-(props.shift ?? 0) * props.zoom}px)`,
  transition: `transform ${props.shiftMs ?? 0}ms linear`,
}));

const burstAt = computed(() => props.spots.find((s) => s.id === props.picked?.spot) ?? props.spots[0]!);

function place(dx: number, dy: number) {
  return {
    left: `${(props.stand[0] + dx) * props.zoom}px`,
    top: `${(props.stand[1] + dy) * props.zoom}px`,
    '--w': `${HERB.width * props.unit}px`,
    '--h': `${HERB.height * props.unit}px`,
    '--z': `${props.unit}px`,
  };
}
</script>

<style scoped>
.gh-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.gh-spot {
  position: absolute;
  z-index: 1;
  width: var(--w);
  height: var(--h);
  transform: translate(-50%, -88%);
}
/* a luz da erva no chão: um halo de mana que respira, sem filtrar a cena */
.gh-glow {
  position: absolute;
  left: -30%;
  right: -30%;
  bottom: -14%;
  height: 70%;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(96, 220, 245, 0.5), rgba(96, 220, 245, 0) 68%);
  mix-blend-mode: screen;
  opacity: 0;
}
.gh-glow.is-stage-2 {
  opacity: 1;
  animation: gh-breathe 2.6s ease-in-out infinite;
}
.gh-glow.is-stage-1 {
  opacity: 0.4;
}
/* a sombra encostada no chão, para a erva não flutuar sobre a pintura */
.gh-spot::after {
  content: '';
  position: absolute;
  left: 22%;
  right: 22%;
  bottom: 1%;
  height: 11%;
  border-radius: 50%;
  background: rgba(6, 10, 22, 0.5);
  z-index: -1;
}
.gh-herb {
  position: absolute;
  inset: 0;
  background-repeat: no-repeat;
  background-size: 100% 100%;
  transform-origin: 50% 100%;
}
.gh-herb.is-stage-1 {
  animation: gh-grow 0.6s steps(4) both;
}
.gh-herb.is-stage-2 {
  animation: gh-grow 0.6s steps(5) both;
}
.gh-mote {
  position: absolute;
  left: 30%;
  top: 8%;
  width: var(--z);
  height: var(--z);
  background: #8cf1ff;
  animation: gh-rise 2.8s steps(14) infinite;
}
.gh-mote:nth-of-type(2) {
  left: 52%;
}
.gh-mote:nth-of-type(3) {
  left: 72%;
}
/* o brilho da colheita: pontos de mana saindo da erva em leque */
.gh-burst {
  position: absolute;
  z-index: 2;
  width: var(--w);
  height: var(--h);
  transform: translate(-50%, -88%);
}
.gh-burst i {
  position: absolute;
  left: 50%;
  top: 35%;
  width: calc(var(--z) * 2);
  height: calc(var(--z) * 2);
  background: #8cf1ff;
  box-shadow: 0 0 0 var(--z) rgba(96, 220, 245, 0.25);
  animation: gh-burst 0.9s steps(9) both;
  --angle: calc(var(--n) * 45deg);
}
@keyframes gh-burst {
  from {
    transform: translate(-50%, 0) rotate(var(--angle)) translateY(0);
    opacity: 1;
  }
  to {
    transform: translate(-50%, 0) rotate(var(--angle)) translateY(calc(var(--z) * -16));
    opacity: 0;
  }
}
@keyframes gh-grow {
  from {
    transform: scale(0.25);
    opacity: 0.4;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}
@keyframes gh-breathe {
  50% {
    opacity: 0.55;
  }
}
@keyframes gh-rise {
  from {
    transform: translateY(0);
    opacity: 1;
  }
  to {
    transform: translateY(calc(var(--z) * -14));
    opacity: 0;
  }
}
</style>
