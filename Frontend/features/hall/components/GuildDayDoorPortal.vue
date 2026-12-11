<template>
  <!--
    PORTA EM ARCO DO MEZANINO → Gabinete do Dia (/day). Vive dentro do GuildSceneSpace (frações da imagem).
    Mesma folha pintada e mesma animação da porta da Biblioteca (GuildLibraryPortal), no tamanho deste vão: a arte tem
    só o arco de pedra. O estandarte ao lado leva ao mesmo lugar (a área de clique cobre os dois).
  -->
  <div class="day-door" :class="{ 'is-open': open }">
    <div class="doorway" :style="DOOR_STYLE" aria-hidden="true">
      <div v-show="frame > 0" class="inside" />
      <div class="door-sprite" :style="spriteStyle" />
    </div>

    <!-- a grade do mezanino volta por cima da porta (recorte da própria arte), menos no vão entre os balaústres -->
    <svg
      class="railing"
      :style="RAIL_STYLE"
      :viewBox="RAIL_VIEW"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <clipPath id="day-door-railing">
        <path :d="RAIL_PATH" clip-rule="evenodd" />
      </clipPath>
      <image
        :href="HALL_ART"
        :width="HALL_IMAGE.width"
        :height="HALL_IMAGE.height"
        clip-path="url(#day-door-railing)"
      />
    </svg>

    <!-- vazamento de luz: nasce na fresta e se espalha um pouco para fora do vão -->
    <div class="light-leak" :style="LEAK_STYLE" :data-active="frame > 0" aria-hidden="true">
      <div class="leak-glow" />
      <div class="leak-spill" />
      <span class="mote mote-1" />
      <span class="mote mote-2" />
      <span class="mote mote-3" />
    </div>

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
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { HALL_IMAGE } from '~/composables/scene/useSceneSpace';

const props = defineProps<{ isTransitioning?: boolean; forceOpen?: boolean }>();
const emit = defineEmits<{
  (e: 'hover'): void;
  (e: 'leave'): void;
  (e: 'click'): void;
  (e: 'updateTooltip', msg: string | null): void;
}>();

/** Fundo do Saguão (ligado por `:href`, para o compilador não tentar importar o arquivo). */
const HALL_ART = '/imagens/Entrada-expandida.webp';
const TOOLTIP = '⏳ Gabinete do Dia: sua rotina e as missões de hoje';

/** Quadros de `/vfx/door-spritesheet.webp` (os mesmos da Biblioteca): posição, largura e descida da folha. */
const FRAMES = [
  { x: 0, w: 324, offsetY: 0 },
  { x: 327, w: 319, offsetY: 0 },
  { x: 1247, w: 264, offsetY: 0 },
  { x: 1514, w: 251, offsetY: 10 },
  { x: 1767, w: 238, offsetY: 15 },
  { x: 2007, w: 212, offsetY: 20 },
  { x: 2222, w: 188, offsetY: 30 },
  { x: 2413, w: 167, offsetY: 40 },
] as const;
const SHEET = { w: 2584, h: 924 } as const;
const OPEN_MS = 500;
const CLOSE_MS = 380;

/** Caixas em px da arte de 5056×3392 (medidas com recorte e régua). */
const DOOR = { x: 2887, y: 1474, w: 32, h: 168 } as const;
/** Grade na frente da porta, e o vão entre dois balaústres por onde a porta aparece. */
const RAIL = { x: 2882, y: 1578, w: 42, h: 66 } as const;
const GAP = { x: 2892, y: 1594, w: 14, h: 48 } as const;
/** Clique: do arco da porta até o estandarte (os dois são estreitos). */
const HIT = { x: 2876, y: 1412, w: 140, h: 232 } as const;
/** Até onde a luz alcança. */
const LEAK = { x: 2836, y: 1442, w: 150, h: 200 } as const;

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;
const box = (b: { x: number; y: number; w: number; h: number }) => ({
  left: pct(b.x / HALL_IMAGE.width),
  top: pct(b.y / HALL_IMAGE.height),
  width: pct(b.w / HALL_IMAGE.width),
  height: pct(b.h / HALL_IMAGE.height),
});
const DOOR_STYLE = box(DOOR);
const RAIL_STYLE = box(RAIL);
const RAIL_VIEW = `${RAIL.x} ${RAIL.y} ${RAIL.w} ${RAIL.h}`;
const rectPath = (b: { x: number; y: number; w: number; h: number }) =>
  `M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}Z`;
const RAIL_PATH = `${rectPath(RAIL)} ${rectPath(GAP)}`;
const HIT_STYLE = box(HIT);
const LEAK_STYLE = computed(() => ({
  ...box(LEAK),
  opacity: String(frame.value / (FRAMES.length - 1)),
}));

const { playDoorOpenSound, playDoorCloseSound } = useGuildAudio();
const hovered = ref(false);
const open = computed(() => hovered.value || props.forceOpen === true);

const frame = ref(0);
let raf: number | null = null;

function stopAnimation() {
  if (raf !== null) cancelAnimationFrame(raf);
  raf = null;
}

/** Passa pelos quadros com curva "ease-out cúbica", como na Biblioteca. */
function animateTo(target: number, duration: number) {
  stopAnimation();
  const from = frame.value;
  let start: number | null = null;
  const tick = (now: number) => {
    start ??= now;
    const t = Math.min((now - start) / duration, 1);
    frame.value = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
    raf = t < 1 ? requestAnimationFrame(tick) : null;
  };
  raf = requestAnimationFrame(tick);
}

watch(open, (value) => animateTo(value ? FRAMES.length - 1 : 0, value ? OPEN_MS : CLOSE_MS), {
  immediate: props.forceOpen === true,
});
onUnmounted(stopAnimation);

const spriteStyle = computed(() => {
  const { x, w, offsetY } = FRAMES[frame.value] ?? FRAMES[0];
  return {
    // além dos quadros, a folha encolhe mais um pouco: o vão é fino e a sala precisa aparecer
    width: pct((w / FRAMES[0].w) * (1 - (0.4 * frame.value) / (FRAMES.length - 1))),
    backgroundSize: `${pct(SHEET.w / w)} 100%`,
    backgroundPosition: `${pct(x / (SHEET.w - w))} 0`,
    transform: `translateY(${pct(offsetY / SHEET.h)})`,
  };
});

function onEnter() {
  hovered.value = true;
  playDoorOpenSound(OPEN_MS);
  emit('hover');
  emit('updateTooltip', TOOLTIP);
}
function onLeave() {
  hovered.value = false;
  if (!props.forceOpen) playDoorCloseSound(CLOSE_MS);
  emit('leave');
  emit('updateTooltip', null);
}

defineExpose({ DOOR, HIT, TOOLTIP, frame });
</script>

<style scoped>
.day-door {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.doorway,
.railing,
.light-leak,
.door-hit {
  position: absolute;
}

/* contorno do vão: arco em cima; embaixo ele desce até o chão, atrás da grade do mezanino */
.doorway {
  overflow: hidden;
  border-radius: 50% 50% 0 0 / 14% 14% 0 0;
}

/* atrás da folha: um recorte da própria arte do Gabinete do Dia (a janela do entardecer) */
.inside {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: url('/imagens/Day-porta.webp') center / 100% 100% no-repeat;
  animation: room-flicker 2.6s ease-in-out infinite;
}

/* espessura da parede: sombra nas bordas do vão */
.inside::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow:
    inset 0 3px 4px rgba(40, 12, 4, 0.7),
    inset -2px 0 3px rgba(40, 12, 4, 0.5);
}

/* a madeira da folha fica na penumbra do mezanino */
.door-sprite {
  position: absolute;
  top: 0;
  left: 0;
  /* a folha é desenhada em perspectiva: a base inclinada passa do vão */
  height: 112%;
  background-image: url('/vfx/door-spritesheet.webp');
  background-repeat: no-repeat;
  filter: brightness(0.82) saturate(0.85);
}

/* aberta, a beirada da folha pega a luz de dentro */
.is-open .door-sprite {
  filter: brightness(0.72) saturate(0.85) drop-shadow(1px 0 2px rgba(255, 190, 90, 0.95));
}

.light-leak {
  mix-blend-mode: screen;
}

.leak-glow,
.leak-spill {
  position: absolute;
  filter: blur(6px);
}

.leak-glow {
  inset: 0 5% 20%;
  background: radial-gradient(
    ellipse at 52% 45%,
    rgba(255, 170, 50, 0.75),
    rgba(245, 124, 0, 0.32) 40%,
    transparent 70%
  );
  animation: leak-pulse 3s ease-in-out infinite alternate;
}

.leak-spill {
  left: 5%;
  right: 5%;
  bottom: 0;
  height: 40%;
  background: radial-gradient(
    ellipse at 50% 20%,
    rgba(255, 155, 0, 0.8),
    rgba(224, 80, 0, 0.28) 50%,
    transparent 75%
  );
  animation: leak-pulse 3.2s ease-in-out infinite alternate-reverse;
}

.mote {
  position: absolute;
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #fff8e1;
  box-shadow: 0 0 4px #ffb300;
  opacity: 0;
}

.light-leak[data-active='true'] .mote {
  animation: mote-float 3s ease-in-out infinite;
}

.mote-1 {
  left: 52%;
  top: 40%;
}

.mote-2 {
  left: 60%;
  top: 55%;
  animation-delay: 0.7s !important;
}

.mote-3 {
  left: 46%;
  top: 62%;
  animation-delay: 1.3s !important;
}

@keyframes room-flicker {
  0%,
  100% {
    filter: brightness(1);
  }
  30% {
    filter: brightness(1.1);
  }
  55% {
    filter: brightness(0.96);
  }
  80% {
    filter: brightness(1.06);
  }
}

@keyframes leak-pulse {
  from {
    opacity: 0.8;
  }
  to {
    opacity: 1;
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
    transform: translate(8px, -14px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .inside,
  .leak-glow,
  .leak-spill,
  .light-leak .mote {
    animation: none !important;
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
