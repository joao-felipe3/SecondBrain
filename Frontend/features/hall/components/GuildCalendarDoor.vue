<template>
  <!--
    PORTA DUPLA DO MEZANINO → Calendário. Só o desenho: o hover e o clique são da área do mezanino e da flâmula
    (GuildDiegeticHotspots). Vive dentro do GuildSceneSpace. As duas folhas giram para dentro da sala e a luz bate na
    moldura e no arco de pedra. O corrimão e os balaústres ficam de fora do recorte, então continuam na frente.
  -->
  <div class="calendar-door" :class="{ 'is-open': isOpen }" aria-hidden="true">
    <!-- fechada, a pintura de fundo já é a porta: o desenho só existe enquanto abre ou está aberta -->
    <svg
      v-show="progress > 0"
      class="drawing"
      :style="VIEW_STYLE"
      :viewBox="`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`"
      preserveAspectRatio="none"
    >
      <image :href="LIGHT_ART" v-bind="VIEW_BOX" preserveAspectRatio="none" :opacity="progress" />

      <clipPath id="calendar-door-opening"><path :d="OPENING_PATH" /></clipPath>
      <g clip-path="url(#calendar-door-opening)">
        <image class="inside" :href="ROOM_ART" v-bind="OPENING_BOX" preserveAspectRatio="none" />
        <g v-for="leaf in LEAVES" :key="leaf.id" class="leaf" :transform="leafTransform(leaf.hinge)">
          <clipPath :id="`calendar-door-${leaf.id}`">
            <rect :x="leaf.x" :y="OPENING.y" :width="leaf.w" :height="OPENING.h" />
          </clipPath>
          <g :clip-path="`url(#calendar-door-${leaf.id})`">
            <image :href="LEAVES_ART" v-bind="OPENING_BOX" preserveAspectRatio="none" />
            <rect
              :x="leaf.x"
              :y="OPENING.y"
              :width="leaf.w"
              :height="OPENING.h"
              fill="#1e0a04"
              :opacity="0.4 * progress"
            />
          </g>
        </g>
        <!-- espessura das folhas: a borda solta pega a luz de dentro -->
        <rect
          v-for="leaf in LEAVES"
          :key="leaf.id"
          :x="leafEdge(leaf) - 1.4"
          :y="OPENING.y"
          width="2.8"
          :height="OPENING.h"
          fill="#d98a45"
          :opacity="progress"
        />
      </g>
      <!-- traço do vão, como nas outras aberturas da pintura (fechada, ele é o contorno da folha) -->
      <path :d="ARCH_PATH" fill="none" stroke="#2e120b" stroke-width="1.8" :opacity="progress" />

      <g v-if="isOpen" class="motes" fill="#fff3cf">
        <circle cx="2590" cy="1560" r="1.6" />
        <circle cx="2622" cy="1540" r="1.4" />
        <circle cx="2650" cy="1566" r="1.5" />
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { imageRectToPercentStyle, type Rect } from '~/composables/scene/useSceneSpace';
import { useDoorSwing } from '~/features/hall/composables/useDoorSwing';

const props = defineProps<{ open?: boolean }>();

/** Recortes das próprias pinturas (`scripts/hall-calendar-door.py`), ligados por `:href` para o compilador não importar. */
const LEAVES_ART = '/imagens/Mezanino-folhas.webp';
const LIGHT_ART = '/imagens/Mezanino-luz.webp';
const ROOM_ART = '/imagens/Calendar-porta.webp';
const OPEN_MS = 700;
const CLOSE_MS = 450;
/** Passar da porta para a flâmula sai de uma área e entra na outra: a porta espera um pouco antes de fechar. */
const CLOSE_DELAY_MS = 90;
/** Largura que sobra de cada folha aberta, em fração da fechada. */
const OPEN_LEAF = 0.2;

/** Caixas e contornos em px da arte de 5056×3392 (medidos com recorte e grade de 10 px). */
const VIEW: Rect = { x: 2510, y: 1444, w: 220, h: 200 };
const OPENING: Rect = { x: 2548, y: 1490, w: 143, h: 152 };
/** Risco entre as duas folhas. */
const SEAM = 2615.6;
const LEAVES = [
  { id: 'left', x: OPENING.x, w: SEAM - OPENING.x, hinge: 2549 },
  { id: 'right', x: SEAM, w: OPENING.x + OPENING.w - SEAM, hinge: 2690 },
] as const;
/** O vão por cima do corrimão e, embaixo dele, o que aparece entre os balaústres. */
const GAPS = [
  [2556, 2574],
  [2588, 2607.5],
  [2621, 2640],
  [2654, 2673],
  [2687, 2690],
] as const;
const ARCH_PATH =
  'M2549.5 1577V1566C2550 1541 2561 1519 2573 1507C2586 1497 2602 1491.5 2617 1491.5' +
  'C2636 1491.5 2660 1504 2673 1518C2684 1532 2689.5 1552 2689.5 1577';
const OPENING_PATH = [
  `${ARCH_PATH}Z`,
  ...GAPS.map(([from, to]) => `M${from} 1594H${to}V1641H${from}Z`),
].join('');

const imageBox = ({ x, y, w, h }: Rect) => ({ x, y, width: w, height: h });
const VIEW_BOX = imageBox(VIEW);
const OPENING_BOX = imageBox(OPENING);
const VIEW_STYLE = imageRectToPercentStyle(VIEW);

const isOpen = ref(false);
const progress = useDoorSwing(isOpen, OPEN_MS, CLOSE_MS);
const { playDoorOpenSound, playDoorCloseSound } = useGuildAudio();

let closing: ReturnType<typeof setTimeout> | undefined;
watch(
  () => props.open === true,
  (wanted) => {
    clearTimeout(closing);
    if (wanted && !isOpen.value) {
      isOpen.value = true;
      playDoorOpenSound(OPEN_MS);
    } else if (!wanted && isOpen.value) {
      closing = setTimeout(() => {
        isOpen.value = false;
        playDoorCloseSound(CLOSE_MS);
      }, CLOSE_DELAY_MS);
    }
  },
  { immediate: true },
);
onUnmounted(() => clearTimeout(closing));

const leafScale = () => 1 - (1 - OPEN_LEAF) * progress.value;
/** Cada folha encolhe em direção à dobradiça; a borda solta vai para o fundo da sala, então ela diminui um pouco. */
function leafTransform(hinge: number) {
  const shrink = 1 - 0.04 * progress.value;
  const middle = OPENING.y + OPENING.h / 2;
  return `translate(${hinge} ${middle}) scale(${leafScale().toFixed(4)} ${shrink.toFixed(4)}) translate(${-hinge} ${-middle})`;
}
const leafEdge = ({ hinge }: (typeof LEAVES)[number]) => hinge + (SEAM - hinge) * leafScale();
</script>

<style scoped>
.calendar-door {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.drawing {
  position: absolute;
  overflow: visible;
}

.is-open .inside {
  animation: room-flicker 2.8s ease-in-out infinite;
}

.motes circle {
  opacity: 0;
  animation: mote-float 3.2s ease-in-out infinite;
}

.motes circle:nth-child(2) {
  animation-delay: 0.9s;
}

.motes circle:nth-child(3) {
  animation-delay: 1.7s;
}

@keyframes room-flicker {
  0%,
  100% {
    opacity: 1;
  }
  30% {
    opacity: 0.92;
  }
  55% {
    opacity: 1;
  }
  80% {
    opacity: 0.95;
  }
}

@keyframes mote-float {
  0% {
    opacity: 0;
    transform: translate(0, 0);
  }
  40% {
    opacity: 0.9;
  }
  100% {
    opacity: 0;
    transform: translate(8px, -36px);
  }
}

/* Com os efeitos de animação desligados a porta continua abrindo (como as outras): só a luz para de tremular */
@media (prefers-reduced-motion: reduce) {
  .is-open .inside,
  .motes circle {
    animation: none;
  }
}
</style>
