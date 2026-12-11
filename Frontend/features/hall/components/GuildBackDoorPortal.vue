<template>
  <!--
    PORTA DO FUNDO DO SALÃO CENTRAL → Taverna da Guilda (/shop). Vive dentro do GuildSceneSpace (frações da imagem).
    A porta fica logo abaixo da flâmula do mezanino (que leva ao Calendário): por isso a área clicável começa abaixo
    da ponta da flâmula e para antes das mesas pintadas. No hover as duas folhas (recortadas da própria pintura)
    giram para dentro e mostram a Taverna acesa; nunca um brilho no arco de cima.
  -->
  <div class="back-door" :class="{ 'is-lit': lit }">
    <!-- o vão: a Taverna lá dentro e as duas folhas por cima. Recortado no arco e na quina da mesa da frente -->
    <div v-show="progress > 0" class="opening" :style="OPENING_STYLE" aria-hidden="true">
      <div class="stage">
        <div class="inside" />
        <div class="leaf leaf-left" :style="leftLeafStyle" />
        <div class="leaf leaf-right" :style="rightLeafStyle" />
      </div>
    </div>
    <!-- luz que vaza pela soleira: só desenho, não recebe clique -->
    <div class="door-light" :style="DOOR_STYLE" aria-hidden="true">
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
import { computed, onUnmounted, ref, watch } from 'vue';
import { HALL_IMAGE } from '~/composables/scene/useSceneSpace';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';

const props = defineProps<{ isTransitioning?: boolean; forceOpen?: boolean }>();
const emit = defineEmits<{
  (e: 'hover'): void;
  (e: 'leave'): void;
  (e: 'click'): void;
  (e: 'updateTooltip', msg: string | null): void;
}>();

const TOOLTIP = '🍺 Taverna da Guilda: trocar moedas por recompensas';

/** Caixas em px da arte de 5056×3392 (medidas com recorte e grade de 50 px). */
const DOOR = { x: 2530, y: 1765, w: 165, h: 195 } as const;
/** Clique: da altura dos ombros do arco (abaixo da ponta da flâmula) até o tampo das mesas da frente. */
const HIT = { x: 2522, y: 1815, w: 181, h: 110 } as const;
/** Chão iluminado diante da porta (passa por trás das mesas pintadas). */
const SPILL = { x: 2470, y: 1935, w: 285, h: 120 } as const;

/** Madeira das duas folhas (por dentro do batente) e a linha onde elas se encontram. */
const OPENING = { x: 2543, y: 1778, w: 137, h: 188 } as const;
const SPLIT = 69;
const ARCH_RISE = 60;
/** Quina da mesa pintada que passa na frente da porta (px dentro do vão): fica de fora do recorte. */
const TABLE_CORNER = [
  [33, 188],
  [43, 173],
  [42, 170.5],
  [0, 169],
] as const;
const OPEN_MS = 650;
const CLOSE_MS = 420;
/** Quanto cada folha gira para dentro quando a porta está toda aberta. */
const OPEN_ANGLE = 80;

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

const arch = Array.from({ length: 17 }, (_, i) => {
  const a = Math.PI * (1 - i / 16);
  return [(OPENING.w / 2) * (1 + Math.cos(a)), ARCH_RISE * (1 - Math.sin(a))] as const;
});
const OPENING_STYLE = {
  ...box(OPENING),
  clipPath: `polygon(${[...arch, [OPENING.w, OPENING.h] as const, ...TABLE_CORNER]
    .map(([x, y]) => `${pct(x / OPENING.w)} ${pct(y / OPENING.h)}`)
    .join(', ')})`,
};

/** Cada folha mostra o seu pedaço da arte do saguão, então fechada ela é a própria pintura. */
const leaf = (x: number, w: number) => ({
  left: pct(x / OPENING.w),
  width: pct(w / OPENING.w),
  backgroundSize: `${pct(HALL_IMAGE.width / w)} ${pct(HALL_IMAGE.height / OPENING.h)}`,
  backgroundPosition: `${pct((OPENING.x + x) / (HALL_IMAGE.width - w))} ${pct(
    OPENING.y / (HALL_IMAGE.height - OPENING.h),
  )}`,
});
const LEFT_LEAF = leaf(0, SPLIT);
const RIGHT_LEAF = leaf(SPLIT, OPENING.w - SPLIT);

const hovered = ref(false);
const lit = computed(() => hovered.value || props.forceOpen === true);

/**
 * Abertura de 0 (fechada) a 1 (aberta), animada por requestAnimationFrame com curva ease-out cúbica, como na
 * Biblioteca. Não usa transição CSS: o Windows do usuário tem os efeitos de animação desligados e o
 * prefers-reduced-motion faria a porta pular direto para aberta.
 */
const progress = ref(0);
let raf: number | null = null;

function stopAnimation() {
  if (raf !== null) cancelAnimationFrame(raf);
  raf = null;
}

function animateTo(target: number, duration: number) {
  stopAnimation();
  const from = progress.value;
  let start: number | null = null;
  const tick = (now: number) => {
    start ??= now;
    const t = Math.min((now - start) / duration, 1);
    progress.value = from + (target - from) * (1 - (1 - t) ** 3);
    raf = t < 1 ? requestAnimationFrame(tick) : null;
  };
  raf = requestAnimationFrame(tick);
}

watch(lit, (value) => animateTo(value ? 1 : 0, value ? OPEN_MS : CLOSE_MS), {
  immediate: props.forceOpen === true,
});
onUnmounted(stopAnimation);

/** Ao girar para dentro, a folha recua (perspectiva), escurece e pega sombra na borda solta. */
const leafMotion = (side: 1 | -1) => {
  const p = progress.value;
  return {
    transform: `rotateY(${+(side * p * OPEN_ANGLE).toFixed(2)}deg)`,
    filter: `brightness(${+(1 - 0.3 * p).toFixed(3)})`,
    '--shade': +p.toFixed(3),
  };
};
const leftLeafStyle = computed(() => ({ ...LEFT_LEAF, ...leafMotion(1) }));
const rightLeafStyle = computed(() => ({ ...RIGHT_LEAF, ...leafMotion(-1) }));

const { playDoorOpenSound, playDoorCloseSound } = useGuildAudio();

function onEnter() {
  if (!lit.value) playDoorOpenSound(OPEN_MS);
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

defineExpose({ DOOR, HIT, SPILL, OPENING, TOOLTIP, progress });
</script>

<style scoped>
.back-door {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.opening,
.door-light,
.floor-spill,
.door-hit {
  position: absolute;
}

/* fechada, a pintura de fundo já é a porta: o desenho só aparece enquanto abre ou está aberta (v-show) */
.opening {
  container-type: inline-size;
}

/* perspectiva curta (1,4× a largura do vão): a borda solta da folha afina e recua ao abrir */
.stage {
  position: absolute;
  inset: 0;
  perspective: 140cqw;
}

.inside {
  position: absolute;
  inset: 0;
  background: url('/imagens/Taverna-porta.webp') center / cover no-repeat;
}

.is-lit .inside {
  animation: tavern-flicker 2.4s ease-in-out infinite;
}

/* a pintura já traz a espessura da parede: só uma sombra leve no alto do vão, sob o arco */
.inside::after {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow: inset 0 4px 5px rgba(40, 12, 4, 0.45);
}

.leaf {
  position: absolute;
  top: 0;
  bottom: 0;
  background-image: url('/imagens/Entrada-expandida.webp');
  background-repeat: no-repeat;
}

.leaf-left {
  transform-origin: left center;
}

.leaf-right {
  transform-origin: right center;
}

/* sombra que cresce na borda solta enquanto a folha vira para dentro */
.leaf::after {
  content: '';
  position: absolute;
  inset: 0;
  opacity: calc(var(--shade, 0) * 0.85);
}

.leaf-left::after {
  background: linear-gradient(90deg, transparent 35%, rgba(30, 10, 4, 0.75));
}

.leaf-right::after {
  background: linear-gradient(270deg, transparent 35%, rgba(30, 10, 4, 0.75));
}

.door-light {
  overflow: hidden;
  border-radius: 48% 48% 0 0 / 30% 30% 0 0;
}

.door-sill {
  position: absolute;
  left: 6%;
  right: 6%;
  bottom: 0;
  height: 7%;
  opacity: 0;
  background: radial-gradient(ellipse at 50% 100%, hsla(40, 100%, 70%, 0.4), transparent 70%);
  mix-blend-mode: screen;
  transition: opacity 0.35s ease;
}

/* a luz da lareira de dentro se espalha pelo chão e tremula */
.floor-spill {
  opacity: 0;
  background: radial-gradient(ellipse 50% 70% at 50% 18%, hsla(36, 100%, 62%, 0.5), transparent 75%);
  /* sem borda dura em cima: a luz nasce na soleira e some no chão */
  mask-image: linear-gradient(180deg, transparent 0%, #000 22%, #000 55%, transparent 100%);
  mix-blend-mode: screen;
  transition: opacity 0.45s ease;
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

/* Com os efeitos de animação desligados a porta continua abrindo (como na Biblioteca): só a luz para de tremular */
@media (prefers-reduced-motion: reduce) {
  .is-lit .inside,
  .is-lit .door-sill,
  .is-lit .floor-spill {
    animation: none;
  }
}
</style>
