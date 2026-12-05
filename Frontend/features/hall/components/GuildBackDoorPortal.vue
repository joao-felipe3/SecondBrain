<template>
  <!--
    PORTA DO FUNDO DO SALÃO CENTRAL → Taverna da Guilda (/shop). Vive dentro do GuildSceneSpace (frações da imagem).
    A porta fica logo abaixo da flâmula do mezanino (que leva ao Calendário): por isso a área clicável começa abaixo
    da ponta da flâmula e para antes das mesas pintadas, e o efeito é a luz da taverna vazando PELA PORTA (fresta,
    soleira e chão), nunca um brilho no arco de cima.
  -->
  <div class="back-door" :class="{ 'is-lit': lit }">
    <!-- luz que vaza pela porta: só desenho, não recebe clique -->
    <div class="door-light" :style="DOOR_STYLE" aria-hidden="true">
      <span class="door-slit" />
      <span class="door-sill" />
    </div>
    <div class="floor-spill" :style="SPILL_STYLE" aria-hidden="true" />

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
import { HALL_IMAGE } from '~/composables/scene/useSceneSpace';

const props = defineProps<{ isTransitioning?: boolean; forceOpen?: boolean }>();
const emit = defineEmits<{
  (e: 'hover'): void;
  (e: 'leave'): void;
  (e: 'click'): void;
  (e: 'updateTooltip', msg: string | null): void;
}>();

const TOOLTIP = '🪙 Taverna da Guilda: trocar moedas por recompensas';

/** Caixas em px da arte de 5056×3392 (medidas com recorte e grade de 50 px). */
const DOOR = { x: 2530, y: 1765, w: 165, h: 195 } as const;
/** Clique: da altura dos ombros do arco (abaixo da ponta da flâmula) até o tampo das mesas da frente. */
const HIT = { x: 2522, y: 1815, w: 181, h: 110 } as const;
/** Chão iluminado diante da porta (passa por trás das mesas pintadas). */
const SPILL = { x: 2470, y: 1935, w: 285, h: 120 } as const;

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;
const box = (b: { x: number; y: number; w: number; h: number }) => ({
  left: pct(b.x / HALL_IMAGE.width),
  top: pct(b.y / HALL_IMAGE.height),
  width: pct(b.w / HALL_IMAGE.width),
  height: pct(b.h / HALL_IMAGE.height),
});
const DOOR_STYLE = box(DOOR);
const HIT_STYLE = box(HIT);
const SPILL_STYLE = box(SPILL);

const hovered = ref(false);
const lit = computed(() => hovered.value || props.forceOpen === true);

function onEnter() {
  hovered.value = true;
  emit('hover');
  emit('updateTooltip', TOOLTIP);
}
function onLeave() {
  hovered.value = false;
  emit('leave');
  emit('updateTooltip', null);
}

defineExpose({ DOOR, HIT, SPILL, TOOLTIP });
</script>

<style scoped>
.back-door {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.door-light,
.floor-spill,
.door-hit {
  position: absolute;
}

/* fresta entre as duas folhas e a soleira: a taverna está acesa lá dentro */
.door-light {
  overflow: hidden;
  border-radius: 48% 48% 0 0 / 30% 30% 0 0;
}

/* calor de dentro: a madeira da porta esquenta de baixo para cima */
.door-light::before {
  content: '';
  position: absolute;
  inset: 0;
  opacity: 0;
  background: radial-gradient(ellipse 70% 60% at 50% 92%, hsla(36, 100%, 62%, 0.65), transparent 75%);
  mix-blend-mode: screen;
  transition: opacity 0.4s ease;
}

.is-lit .door-light::before {
  opacity: 1;
  animation: tavern-flicker 2.4s ease-in-out infinite;
}

.door-slit,
.door-sill {
  position: absolute;
  opacity: 0;
  transition: opacity 0.35s ease;
  mix-blend-mode: screen;
}

.door-slit {
  left: 48.5%;
  top: 22%;
  width: 3%;
  height: 74%;
  background: linear-gradient(180deg, transparent, hsl(38, 100%, 70%) 25%, hsl(32, 100%, 62%));
  filter: blur(1px);
}

.door-sill {
  left: 6%;
  right: 6%;
  bottom: 0;
  height: 7%;
  background: radial-gradient(ellipse at 50% 100%, hsl(40, 100%, 72%), transparent 70%);
}

/* ao parar sobre a porta, ela parece entreaberta: a luz da lareira de dentro tremula */
.floor-spill {
  opacity: 0;
  background: radial-gradient(ellipse 50% 70% at 50% 18%, hsla(36, 100%, 62%, 0.5), transparent 75%);
  /* sem borda dura em cima: a luz nasce na soleira e some no chão */
  mask-image: linear-gradient(180deg, transparent 0%, #000 22%, #000 55%, transparent 100%);
  mix-blend-mode: screen;
  transition: opacity 0.45s ease;
}

.is-lit .door-slit {
  opacity: 0.95;
  animation: tavern-flicker 1.6s ease-in-out infinite;
}

.is-lit .door-sill {
  opacity: 1;
  animation: tavern-flicker 1.9s ease-in-out infinite reverse;
}

.is-lit .floor-spill {
  opacity: 1;
  animation: tavern-flicker 2.2s ease-in-out infinite;
}

@keyframes tavern-flicker {
  0%,
  100% {
    filter: brightness(1);
  }
  30% {
    filter: brightness(1.25);
  }
  55% {
    filter: brightness(0.85);
  }
  80% {
    filter: brightness(1.15);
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
</style>
