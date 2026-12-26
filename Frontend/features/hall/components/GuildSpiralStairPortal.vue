<template>
  <!--
    ESCADA EM CARACOL → Sala de Evolução (/evolution). Vive dentro do GuildSceneSpace. A sala fica lá em cima, fora do
    quadro: no hover, os lampiões pendurados no corrimão acendem um a um, de baixo para cima, e balançam como se
    alguém subisse. Apagados, eles continuam na cena.
  -->
  <div class="spiral-stair" :class="{ 'is-open': open }">
    <!-- a mesma pintura, mais clara, só em volta de cada lampião aceso -->
    <img
      v-show="progress > 0"
      class="light"
      :src="LIGHT_ART"
      :style="[LIGHT_STYLE, { maskImage: lightMask }]"
      alt=""
      aria-hidden="true"
      decoding="async"
    />
    <div
      v-for="(style, i) in GLOW_STYLES"
      :key="`glow-${i}`"
      class="glow"
      :style="[style, { opacity: lit[i] }]"
      aria-hidden="true"
    ></div>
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
import { LANTERNS, litAt } from '~/features/hall/composables/stairLanterns';
import { useDoorSwing } from '~/features/hall/composables/useDoorSwing';
import { useLanternSwing } from '~/features/hall/composables/useLanternSwing';

const props = defineProps<{ isTransitioning?: boolean; forceOpen?: boolean }>();
const emit = defineEmits<{
  (e: 'hover'): void;
  (e: 'leave'): void;
  (e: 'click'): void;
  (e: 'updateTooltip', msg: string | null): void;
}>();

/** Recortes da própria pintura (`scripts/hall-spiral-stairs.py`); o do lampião está na folha de estilo. */
const LIGHT_ART = '/imagens/Caracol-luz.webp';
const TOOLTIP = '⚗️ Evolução: os gráficos do que você já registrou';
const LIGHT_MS = 1700;
const FADE_MS = 700;

/** Caixas em px da arte de 5056×3392 (medidas com recorte e grade). */
const LIGHT: Rect = { x: 3980, y: 600, w: 680, h: 2100 };
/** O lampião na folha de arte: a célula, o gancho dentro dela e o tamanho com que ele aparece na escada. */
const LAMP = { w: 96, h: 164, hookX: 48, hookY: 9.5, scale: 0.8 };
/** Do gancho até a chama, e até onde a luz dela alcança a madeira. */
const FLAME_DROP = 88;
const LIGHT_REACH = 360;
const GLOW_REACH = 210;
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
const pct = (v: number) => `${+(v * 100).toFixed(2)}%`;
const LANTERN_STYLES = LANTERNS.map(({ x, y }) =>
  imageRectToPercentStyle({
    x: x - LAMP.hookX * LAMP.scale,
    y: y - LAMP.hookY * LAMP.scale,
    w: LAMP.w * LAMP.scale,
    h: LAMP.h * LAMP.scale,
  }),
);
const GLOW_STYLES = LANTERNS.map(({ x, y }) =>
  imageRectToPercentStyle({
    x: x - GLOW_REACH,
    y: y + FLAME_DROP - GLOW_REACH,
    w: GLOW_REACH * 2,
    h: GLOW_REACH * 2,
  }),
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
/** Uma poça de luz por lampião, com a força da chama dele. */
const lightMask = computed(() => {
  const size = `${pct(LIGHT_REACH / LIGHT.w)} ${pct(LIGHT_REACH / LIGHT.h)}`;
  return LANTERNS.map(({ x, y }, i) => {
    const at = `${pct((x - LIGHT.x) / LIGHT.w)} ${pct((y + FLAME_DROP - LIGHT.y) / LIGHT.h)}`;
    const force = lit.value[i] ?? 0;
    return `radial-gradient(${size} at ${at}, rgb(0 0 0 / ${force.toFixed(3)}) 30%, rgb(0 0 0 / ${(force * 0.5).toFixed(3)}) 65%, transparent)`;
  }).join(', ');
});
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
.glow,
.lantern,
.stair-hit {
  position: absolute;
}

.light {
  max-width: none;
}

.lantern {
  /* o gancho, que não sai do lugar */
  transform-origin: 50% 5.8%;
}

.lamp {
  position: absolute;
  inset: 0;
  background: url('/imagens/Caracol-lampiao.webp') 0 0 / 200% 100% no-repeat;
}

.lamp.is-lit {
  background-position: 100% 0;
}

/* clarão curto em volta da chama, para a pedra ao lado não ficar com a cor de apagada */
.glow {
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgb(255 150 45 / 62%),
    rgb(255 115 25 / 28%) 35%,
    rgb(220 80 15 / 9%) 68%,
    transparent
  );
  mix-blend-mode: screen;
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
