<template>
  <!--
    ESCADA EM CARACOL → Sala de Evolução (/evolution). Vive dentro do GuildSceneSpace. A sala fica lá em cima, fora do
    quadro: no hover, os lampiões pendurados na escada acendem um a um, de baixo para cima, e balançam como se alguém
    subisse. Apagados, eles continuam na cena. Tudo pintado na própria escada: `scripts/hall-stair-lanterns`.
  -->
  <div class="spiral-stair" :class="{ 'is-open': open }">
    <!-- correias, ganchos, suporte e sombras: não se mexem -->
    <img
      class="ironwork"
      :src="STAIR_ART[0]"
      :style="IRONWORK_STYLE"
      alt=""
      aria-hidden="true"
      fetchpriority="high"
      decoding="async"
    />
    <div class="lights" aria-hidden="true">
      <div
        v-for="(style, i) in LIGHT_STYLES"
        :key="i"
        class="light"
        :style="[style, { opacity: lit[i] }]"
      ></div>
    </div>
    <div
      v-for="(style, i) in LANTERN_STYLES"
      :key="i"
      class="lantern"
      :style="[style, { transform: `rotate(${(angles[i] ?? 0).toFixed(2)}deg)` }]"
      aria-hidden="true"
    >
      <div class="lamp"></div>
      <div class="lamp is-lit" :style="{ opacity: lit[i] }"></div>
    </div>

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
import { LANTERNS, litAt, STAIR_ART } from '~/features/hall/composables/stairLanterns';
import { useDoorSwing } from '~/features/hall/composables/useDoorSwing';
import { useLanternSwing } from '~/features/hall/composables/useLanternSwing';

const props = defineProps<{ isTransitioning?: boolean; forceOpen?: boolean }>();
const emit = defineEmits<{
  (e: 'hover'): void;
  (e: 'leave'): void;
  (e: 'click'): void;
  (e: 'updateTooltip', msg: string | null): void;
}>();

const TOOLTIP = '⚗️ Evolução: os gráficos do que você já registrou';
const LIGHT_MS = 1400;
const FADE_MS = 700;

/** Caixas em px da arte de 5056×3392, as mesmas de `scripts/hall-stair-lanterns/build_lanterns.py`. */
const IRONWORK: Rect = { x: 4072, y: 1322, w: 338, h: 1132 };
/** Um lampião na folha de arte, e a argola em que ele gira dentro dessa célula. */
const CELL = { w: 136, h: 180, hangX: 68, hangY: 14 };
/** Lado do quadrado de luz em volta de cada chama. */
const LIGHT = 560;
const HIT: Rect = { x: 4000, y: 600, w: 650, h: 2060 };
/** Contorno da área de clique: segue a escada e os lampiões, sem a porta da Biblioteca, o escudo e a tocha. */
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
  [4150, 1690],
  [4080, 1590],
  [4080, 1420],
  [4130, 1325],
  [4222, 1310],
  [4222, 1200],
  [4040, 1100],
  [4000, 980],
] as const;

const pct = (v: number) => `${+(v * 100).toFixed(2)}%`;
/** Caixa do lampião `i`, e a coluna dele nas folhas de arte (uma por lampião). */
const boxOf = (rect: Rect, i: number) => ({
  ...imageRectToPercentStyle(rect),
  '--column': pct(i / (LANTERNS.length - 1)),
});
const IRONWORK_STYLE = imageRectToPercentStyle(IRONWORK);
const LANTERN_STYLES = LANTERNS.map(({ x, y }, i) =>
  boxOf({ x: x - CELL.hangX, y: y - CELL.hangY, w: CELL.w, h: CELL.h }, i),
);
const LIGHT_STYLES = LANTERNS.map(({ flame }, i) =>
  boxOf({ x: flame.x - LIGHT / 2, y: flame.y - LIGHT / 2, w: LIGHT, h: LIGHT }, i),
);
const HIT_STYLE = {
  ...imageRectToPercentStyle(HIT),
  clipPath: `polygon(${HIT_SHAPE.map(([x, y]) => `${pct((x - HIT.x) / HIT.w)} ${pct((y - HIT.y) / HIT.h)}`).join(', ')})`,
};

const hovered = ref(false);
const open = computed(() => hovered.value || props.forceOpen === true);
const progress = useDoorSwing(open, LIGHT_MS, FADE_MS, (t) => t);
const angles = useLanternSwing(open, progress);
const lit = computed(() => LANTERNS.map((_, i) => litAt(i, progress.value)));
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

.ironwork,
.lights,
.light,
.lantern,
.lamp,
.stair-hit {
  position: absolute;
}

.ironwork {
  max-width: none;
}

.lights,
.lamp {
  inset: 0;
}

/* cada luz já traz a dos lampiões de baixo: na ordem da subida, a soma é a escada toda acesa */
.light {
  background: url('/imagens/Caracol-luzes.webp') var(--column) 0 / 400% 100% no-repeat;
}

.lantern {
  /* a argola, que não sai do lugar: 14 de 180 */
  transform-origin: 50% 7.78%;
}

.lamp {
  background: url('/imagens/Caracol-lampioes.webp') var(--column) 0 / 400% 200% no-repeat;
}

.lamp.is-lit {
  background-position-y: 100%;
}

.is-open .lights {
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
  .is-open .lights {
    animation: none;
  }
}
</style>
