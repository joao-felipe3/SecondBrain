<template>
  <!--
    PORTA NO ALTO DA ESCADA DO SALÃO CENTRAL → Salão de Crônicas (/chronicles). Vive dentro do GuildSceneSpace.
    A porta está na parede da esquerda, vista de lado: a dobradiça fica na borda de cá e a folha (recortada da
    própria pintura) gira para dentro da sala. A luz sai para a direita: bate no batente de lá e desce os degraus.
  -->
  <div class="stair-door" :class="{ 'is-open': open }">
    <!-- fechada, a pintura de fundo já é a porta: o desenho só existe enquanto abre ou está aberta -->
    <svg
      v-show="progress > 0"
      class="drawing"
      :style="VIEW_STYLE"
      :viewBox="`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <!-- luz da sala no batente de lá e nos degraus: a mesma pintura, mais clara -->
      <image :href="LIGHT_ART" v-bind="VIEW_BOX" preserveAspectRatio="none" :opacity="progress" />

      <clipPath id="stair-door-opening"><path :d="OPENING_PATH" /></clipPath>
      <g clip-path="url(#stair-door-opening)">
        <image class="inside" :href="ROOM_ART" v-bind="OPENING_BOX" preserveAspectRatio="none" />
        <g :transform="leafTransform">
          <image :href="LEAF_ART" v-bind="OPENING_BOX" preserveAspectRatio="none" />
          <path :d="OPENING_PATH" fill="#1e0a04" :opacity="0.35 * progress" />
        </g>
        <!-- espessura da folha: a borda solta pega a luz de dentro -->
        <rect
          :x="leafEdge - 1.6"
          :y="OPENING.y"
          width="2.4"
          :height="OPENING.h"
          fill="#d98a45"
          :opacity="progress"
        />
      </g>

      <g v-if="open" class="motes" fill="#fff3cf">
        <circle cx="2322" cy="1600" r="1.6" />
        <circle cx="2330" cy="1560" r="1.3" />
        <circle cx="2316" cy="1628" r="1.4" />
      </g>
    </svg>

    <button
      class="door-hit"
      type="button"
      :style="HIT_STYLE"
      :aria-label="TOOLTIP"
      :disabled="isTransitioning"
      @mouseenter="onEnter"
      @mouseleave="onLeave"
      @focus="onEnter"
      @blur="onLeave"
      @click="emit('click')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { HALL_IMAGE } from '~/composables/scene/useSceneSpace';
import { useDoorSwing } from '~/features/hall/composables/useDoorSwing';

const props = defineProps<{ isTransitioning?: boolean; forceOpen?: boolean }>();
const emit = defineEmits<{
  (e: 'hover'): void;
  (e: 'leave'): void;
  (e: 'click'): void;
  (e: 'updateTooltip', msg: string | null): void;
}>();

/** Recortes das próprias pinturas (`scripts/hall-stair-door.py`), ligados por `:href` para o compilador não importar. */
const LEAF_ART = '/imagens/Escada-folha.webp';
const LIGHT_ART = '/imagens/Escada-luz.webp';
const ROOM_ART = '/imagens/Chronicles-porta.webp';
const TOOLTIP = '📖 Salão de Crônicas: a história do que você já fez';
const OPEN_MS = 600;
const CLOSE_MS = 400;
/** Largura que sobra da folha aberta, em fração da fechada. */
const OPEN_LEAF = 0.26;

/** Caixas e contornos em px da arte de 5056×3392 (medidos com recorte e grade de 10 px). */
const VIEW = { x: 2230, y: 1430, w: 170, h: 330 } as const;
const HIT = { x: 2262, y: 1440, w: 100, h: 260 } as const;
/** O vão, por dentro do traço escuro da porta. */
const OPENING = { x: 2299, y: 1470, w: 30, h: 180 } as const;
const OPENING_PATH =
  'M2299.5 1650V1508C2300 1492 2304 1480 2311 1471.5C2320 1476 2328 1490 2328.5 1508V1650Z';

const imageBox = ({ x, y, w, h }: typeof VIEW | typeof OPENING) => ({ x, y, width: w, height: h });
const VIEW_BOX = imageBox(VIEW);
const OPENING_BOX = imageBox(OPENING);

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;
const box = (b: { x: number; y: number; w: number; h: number }) => ({
  left: pct(b.x / HALL_IMAGE.width),
  top: pct(b.y / HALL_IMAGE.height),
  width: pct(b.w / HALL_IMAGE.width),
  height: pct(b.h / HALL_IMAGE.height),
});
const VIEW_STYLE = box(VIEW);
const HIT_STYLE = box(HIT);

const hovered = ref(false);
const open = computed(() => hovered.value || props.forceOpen === true);
const progress = useDoorSwing(open, OPEN_MS, CLOSE_MS);

const leafScale = computed(() => 1 - (1 - OPEN_LEAF) * progress.value);
const leafEdge = computed(() => OPENING.x + OPENING.w * leafScale.value);
/** A folha encolhe em direção à dobradiça; a borda solta vem para perto de quem olha, então ela cresce um pouco. */
const leafTransform = computed(() => {
  const grow = 1 + 0.05 * progress.value;
  const middle = OPENING.y + OPENING.h / 2;
  return `translate(${OPENING.x} ${middle}) scale(${leafScale.value.toFixed(4)} ${grow.toFixed(4)}) translate(${-OPENING.x} ${-middle})`;
});

const { playDoorOpenSound, playDoorCloseSound } = useGuildAudio();

function onEnter() {
  if (!open.value) playDoorOpenSound(OPEN_MS);
  hovered.value = true;
  emit('hover');
  emit('updateTooltip', TOOLTIP);
}
function onLeave() {
  if (hovered.value && !props.forceOpen) playDoorCloseSound(CLOSE_MS);
  hovered.value = false;
  emit('leave');
  emit('updateTooltip', null);
}
</script>

<style scoped>
.stair-door {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.drawing,
.door-hit {
  position: absolute;
}

.drawing {
  overflow: visible;
}

.is-open .inside {
  animation: room-flicker 2.6s ease-in-out infinite;
}

.motes circle {
  opacity: 0;
  animation: mote-float 3s ease-in-out infinite;
}

.motes circle:nth-child(2) {
  animation-delay: 0.8s;
}

.motes circle:nth-child(3) {
  animation-delay: 1.5s;
}

@keyframes room-flicker {
  0%,
  100% {
    opacity: 1;
  }
  30% {
    opacity: 0.9;
  }
  55% {
    opacity: 1;
  }
  80% {
    opacity: 0.94;
  }
}

/* a poeira sai da sala com a luz: para a direita e para cima */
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
    transform: translate(26px, -30px);
  }
}

.door-hit {
  pointer-events: auto;
  padding: 0;
  border: 0;
  border-radius: 30%;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.door-hit:focus-visible {
  outline: 2px solid hsla(40, 90%, 70%, 0.8);
  outline-offset: 2px;
}

.door-hit:disabled {
  cursor: default;
}

/* Com os efeitos de animação desligados a porta continua abrindo (como as outras): só a luz para de tremular */
@media (prefers-reduced-motion: reduce) {
  .is-open .inside,
  .motes circle {
    animation: none;
  }
}
</style>
