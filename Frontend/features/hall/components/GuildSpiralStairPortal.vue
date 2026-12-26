<template>
  <!--
    ESCADA EM CARACOL → Sala de Evolução (/evolution). Vive dentro do GuildSceneSpace. A sala fica lá em cima, fora do
    quadro: no hover, a luz sobe pelos degraus (a mesma pintura, mais clara) e os cristais da prateleira da Evolução
    sobem em volta da coluna, crescendo do pequeno azul ao grande verde.
  -->
  <div class="spiral-stair" :class="{ 'is-open': open }">
    <img
      v-show="progress > 0"
      class="light"
      :src="LIGHT_ART"
      :style="[LIGHT_STYLE, { '--reach': progress }]"
      alt=""
      aria-hidden="true"
      decoding="async"
    />
    <!-- a frente da luz é mais forte que o rastro: os degraus acendem um depois do outro -->
    <img
      v-show="progress > 0 && progress < 1"
      class="light front"
      :src="LIGHT_ART"
      :style="[LIGHT_STYLE, { '--reach': progress }]"
      alt=""
      aria-hidden="true"
      decoding="async"
    />

    <canvas
      v-show="progress > 0"
      ref="canvasEl"
      class="crystals"
      :style="[CRYSTALS_STYLE, { opacity: open ? 1 : progress }]"
      :width="CRYSTALS.w * CRYSTALS_SCALE"
      :height="CRYSTALS.h * CRYSTALS_SCALE"
      aria-hidden="true"
    />

    <button
      class="stair-hit"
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
import { imageRectToPercentStyle, type Rect } from '~/composables/scene/useSceneSpace';
import { useCrystalAscent } from '~/features/hall/composables/useCrystalAscent';
import { easeInOut, useDoorSwing } from '~/features/hall/composables/useDoorSwing';

const props = defineProps<{ isTransitioning?: boolean; forceOpen?: boolean }>();
const emit = defineEmits<{
  (e: 'hover'): void;
  (e: 'leave'): void;
  (e: 'click'): void;
  (e: 'updateTooltip', msg: string | null): void;
}>();

/** Recorte da própria pintura (`scripts/hall-spiral-stairs.py`). */
const LIGHT_ART = '/imagens/Caracol-luz.webp';
const TOOLTIP = '⚗️ Evolução: os gráficos do que você já registrou';
const LIGHT_MS = 1100;
const FADE_MS = 500;

/** Caixas em px da arte de 5056×3392 (medidas com recorte e grade). */
const LIGHT: Rect = { x: 3980, y: 600, w: 680, h: 2100 };
/** Até onde os cristais e o brilho deles alcançam; o canvas tem menos pontos que a arte, que aparece reduzida. */
const CRYSTALS: Rect = { x: 3990, y: 700, w: 560, h: 1920 };
const CRYSTALS_SCALE = 0.75;
const HIT: Rect = { x: 4000, y: 600, w: 650, h: 2060 };
/** Contorno da área de clique: segue a escada e deixa de fora a porta da Biblioteca, o escudo e a tocha. */
const HIT_SHAPE = [
  [4000, 600],
  [4060, 600],
  [4130, 750],
  [4400, 890],
  [4600, 1040],
  [4650, 1180],
  [4640, 1560],
  [4440, 1800],
  [4350, 1840],
  [4350, 2060],
  [4600, 2270],
  [4600, 2350],
  [4555, 2660],
  [4220, 2660],
  [4060, 2300],
  [4062, 1830],
  [4222, 1590],
  [4222, 1200],
  [4040, 1100],
  [4000, 980],
] as const;

const LIGHT_STYLE = imageRectToPercentStyle(LIGHT);
const CRYSTALS_STYLE = imageRectToPercentStyle(CRYSTALS);
const pct = (v: number) => `${+(v * 100).toFixed(2)}%`;
const HIT_STYLE = {
  ...imageRectToPercentStyle(HIT),
  clipPath: `polygon(${HIT_SHAPE.map(([x, y]) => `${pct((x - HIT.x) / HIT.w)} ${pct((y - HIT.y) / HIT.h)}`).join(', ')})`,
};

const hovered = ref(false);
const open = computed(() => hovered.value || props.forceOpen === true);
const progress = useDoorSwing(open, LIGHT_MS, FADE_MS, easeInOut);
const canvasEl = ref<HTMLCanvasElement | null>(null);
useCrystalAscent(canvasEl, progress, CRYSTALS);
const { playTorchLightSound } = useGuildAudio();

function onEnter() {
  if (!open.value) playTorchLightSound();
  hovered.value = true;
  emit('hover');
  emit('updateTooltip', TOOLTIP);
}
function onLeave() {
  hovered.value = false;
  emit('leave');
  emit('updateTooltip', null);
}
</script>

<style scoped>
.spiral-stair {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.light,
.crystals,
.stair-hit {
  position: absolute;
}

/* a borda da luz sobe da base da imagem até passar do último degrau */
.light {
  max-width: none;
  mask-image: linear-gradient(
    to top,
    #000 calc(var(--reach) * 130% - 30%),
    transparent calc(var(--reach) * 130%)
  );
}

.front {
  mask-image: linear-gradient(
    to top,
    transparent calc(var(--reach) * 130% - 30%),
    #000 calc(var(--reach) * 130% - 14%),
    transparent calc(var(--reach) * 130%)
  );
  filter: brightness(1.3);
}

.is-open .light {
  animation: room-flicker 2.8s ease-in-out infinite;
}

@keyframes room-flicker {
  0%,
  100% {
    opacity: 1;
  }
  30% {
    opacity: 0.88;
  }
  55% {
    opacity: 1;
  }
  80% {
    opacity: 0.94;
  }
}

.stair-hit {
  pointer-events: auto;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

/* o recorte da área esconderia um contorno por fora: com o teclado, quem mostra o foco é a própria luz */
.stair-hit:focus-visible {
  outline: none;
}

.stair-hit:disabled {
  cursor: default;
}

/* Com os efeitos de animação desligados a luz continua subindo (como as portas abrindo): ela só para de tremular */
@media (prefers-reduced-motion: reduce) {
  .is-open .light {
    animation: none;
  }
}
</style>
