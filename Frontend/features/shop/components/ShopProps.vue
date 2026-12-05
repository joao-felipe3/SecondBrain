<template>
  <!--
    Objetos do balcão da Taverna que respondem ao mouse. Parados, vale a pintura (os recortes só aparecem quando
    se mexem). Com o mouse em cima, cada um se mexe um pouco sozinho, sem brilho de contorno; no clique, faz a sua
    coisa e toca o seu som.
  -->
  <div class="shop-props">
    <!-- Balança: o braço gira no pino; os pratos descem e sobem pendurados -->
    <div class="scale" :class="{ 'is-moving': scaleMoving }" data-prop="scale">
      <img class="plate" :src="SCALE.plateSrc" :style="SCALE.plateStyle" alt="" draggable="false" />
      <img
        v-for="part in SCALE.parts"
        :key="part.name"
        class="part"
        :src="part.src"
        :style="{ ...SCALE.style, ...partStyle(part.name) }"
        alt=""
        draggable="false"
      />
    </div>

    <!-- Moedas: a do topo treme; no clique três saltam girando e caem de volta -->
    <div
      class="coins"
      :class="{ 'is-hover': hovered === 'coins', 'is-jumping': coinsJumping }"
      data-prop="coins"
    >
      <span v-for="(coin, i) in COINS" :key="i" class="coin" :style="coin" />
    </div>

    <!-- Alaúde: cordas desenhadas por cima das pintadas, que vibram -->
    <svg
      class="lute"
      :class="{ 'is-hover': hovered === 'lute', 'is-strummed': strummed }"
      :style="LUTE.style"
      :viewBox="LUTE.viewBox"
      preserveAspectRatio="none"
      data-prop="lute"
    >
      <line
        v-for="(s, i) in LUTE.strings"
        :key="i"
        class="string"
        :x1="s.x1"
        :y1="s.y1"
        :x2="s.x2"
        :y2="s.y2"
        :style="{ animationDelay: `${i * 0.045}s` }"
      />
    </svg>

    <!-- Livro: a folha de cima da página direita vira por cima do lombo -->
    <div
      class="shop-book"
      :class="{ 'is-hover': hovered === 'book', 'is-turning': turning }"
      data-prop="book"
    >
      <img
        class="book-leaf"
        :src="BOOK.src"
        :style="BOOK.style"
        alt=""
        draggable="false"
        @animationend="turning = false"
      />
    </div>

    <button
      v-for="h in HITS"
      :key="h.name"
      type="button"
      class="hit"
      :style="h.style"
      :title="h.label"
      :aria-label="h.label"
      :data-prop-hit="h.name"
      @mouseenter="enter(h.name)"
      @mouseleave="leave(h.name)"
      @focus="enter(h.name)"
      @blur="leave(h.name)"
      @click="h.click"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import {
  SHOP_COINS,
  SHOP_LUTE,
  originIn,
  shopBoxStyle,
  shopCqw,
  shopSpriteUrl,
} from '~/features/shop/composables/useShopScene';
import { SCALE_TIP, scaleIdle, scalePose } from '~/features/shop/composables/useShopMotion';
import sprites from '~/features/shop/data/shop-sprites.json';

const { playScaleSound, playCoinsSound, playLuteSound, playPaperFlipSound } = useGuildAudio();

type PropName = 'scale' | 'coins' | 'lute' | 'book';
const hovered = ref<PropName | null>(null);

// ---------- balança ----------
const sc = sprites.scale;
const SCALE = {
  style: shopBoxStyle(sc),
  plateSrc: shopSpriteUrl('scale-plate'),
  plateStyle: shopBoxStyle(sc.plate),
  parts: (['pan-left', 'pan-right', 'beam'] as const).map((name) => ({
    name,
    src: shopSpriteUrl(`scale-${name}`),
  })),
  leftArm: sc.pivot[0]! - sc.hang.left[0]!,
  rightArm: sc.hang.right[0]! - sc.pivot[0]!,
  pivot: originIn(sc, sc.pivot[0]!, sc.pivot[1]!),
};

const pose = ref({ beam: 0, left: 0, right: 0 });
const scaleMoving = ref(false);
let scaleRaf = 0;
let tipStart = -1;
let idleStart = 0;

function partStyle(name: 'beam' | 'pan-left' | 'pan-right'): Record<string, string> {
  if (name === 'beam')
    return { transformOrigin: SCALE.pivot, transform: `rotate(${pose.value.beam.toFixed(3)}deg)` };
  const dy = name === 'pan-left' ? pose.value.left : pose.value.right;
  return { transform: `translateY(${shopCqw(dy)})` };
}

/** Um laço só para a balança: o vai e vem do clique tem prioridade; sem ele, o balanço leve do hover. */
function scaleFrame(now: number) {
  const t = (now - tipStart) / 1000;
  if (tipStart >= 0 && t < SCALE_TIP.seconds) {
    pose.value = scalePose(t, SCALE.leftArm, SCALE.rightArm);
  } else {
    tipStart = -1;
    if (hovered.value !== 'scale') {
      pose.value = { beam: 0, left: 0, right: 0 };
      scaleMoving.value = false;
      scaleRaf = 0;
      return;
    }
    const beam = scaleIdle((now - idleStart) / 1000);
    const s = Math.sin((beam * Math.PI) / 180);
    pose.value = { beam, left: -SCALE.leftArm * s, right: SCALE.rightArm * s };
  }
  scaleRaf = requestAnimationFrame(scaleFrame);
}

function runScale() {
  scaleMoving.value = true;
  if (!scaleRaf && typeof requestAnimationFrame !== 'undefined')
    scaleRaf = requestAnimationFrame(scaleFrame);
}

function tipScale() {
  tipStart = performance.now();
  playScaleSound();
  runScale();
}

// ---------- moedas ----------
const COINS = SHOP_COINS.jumpers.map((c, i) => ({
  ...shopBoxStyle({ x: c.x - c.size / 2, y: c.y - c.size * 0.35, w: c.size, h: c.size * 0.7 }),
  '--hop': shopCqw(70 + i * 18),
  '--drift': shopCqw((i - 1) * 16),
  animationDelay: `${i * 0.07}s`,
}));
const coinsJumping = ref(false);
let coinsTimer: ReturnType<typeof setTimeout> | undefined;

function jumpCoins() {
  playCoinsSound();
  coinsJumping.value = false;
  clearTimeout(coinsTimer);
  // força a animação a recomeçar num clique repetido
  requestAnimationFrame(() => (coinsJumping.value = true));
  coinsTimer = setTimeout(() => (coinsJumping.value = false), 1300);
}

// ---------- alaúde ----------
const lb = SHOP_LUTE.box;
const LUTE = {
  style: shopBoxStyle(lb),
  viewBox: `0 0 ${lb.w} ${lb.h}`,
  strings: SHOP_LUTE.strings.map((s) => ({
    x1: s.from[0] - lb.x,
    y1: s.from[1] - lb.y,
    x2: s.to[0] - lb.x,
    y2: s.to[1] - lb.y,
  })),
};
const strummed = ref(false);
let strumTimer: ReturnType<typeof setTimeout> | undefined;

function strum() {
  playLuteSound();
  strummed.value = false;
  clearTimeout(strumTimer);
  requestAnimationFrame(() => (strummed.value = true));
  strumTimer = setTimeout(() => (strummed.value = false), 1700);
}

// ---------- livro ----------
const bp = sprites.bookPage;
const BOOK = {
  src: shopSpriteUrl('book-page'),
  style: { ...shopBoxStyle(bp), transformOrigin: originIn(bp, bp.spine, bp.h * 0.75) },
};
const turning = ref(false);

function turnPage() {
  if (turning.value) return;
  playPaperFlipSound();
  turning.value = true;
}

// ---------- áreas de clique ----------
const HITS: Array<{ name: PropName; label: string; style: Record<string, string>; click: () => void }> =
  [
    {
      name: 'scale',
      label: '⚖️ A balança do mercador',
      // para antes do baú de ferro (x 855), que fica logo à direita do braço
      style: shopBoxStyle({ x: 465, y: 1180, w: 388, h: 285 }),
      click: tipScale,
    },
    {
      name: 'coins',
      label: '🪙 Moedas no balcão',
      style: shopBoxStyle(SHOP_COINS.box),
      click: jumpCoins,
    },
    {
      name: 'lute',
      label: '🪕 O alaúde do bardo',
      style: shopBoxStyle({ x: 2585, y: 980, w: 190, h: 330 }),
      click: strum,
    },
    {
      name: 'book',
      label: '📖 O livro de contas',
      style: shopBoxStyle({ x: 2225, y: 1395, w: 530, h: 105 }),
      click: turnPage,
    },
  ];

function enter(name: PropName) {
  hovered.value = name;
  if (name === 'scale') {
    idleStart = performance.now();
    runScale();
  }
}

function leave(name: PropName) {
  if (hovered.value === name) hovered.value = null;
}

onBeforeUnmount(() => {
  cancelAnimationFrame(scaleRaf);
  clearTimeout(coinsTimer);
  clearTimeout(strumTimer);
});

defineExpose({
  hovered,
  pose,
  scaleMoving,
  coinsJumping,
  strummed,
  turning,
  tipScale,
  jumpCoins,
  strum,
  turnPage,
});
</script>

<style scoped>
.shop-props {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.plate,
.part,
.book-leaf {
  position: absolute;
  max-width: none;
  user-select: none;
  pointer-events: none;
}

/* parada, a balança é só a pintura: placa e recortes aparecem quando ela se mexe */
.scale .plate,
.scale .part {
  visibility: hidden;
}

.scale.is-moving .plate,
.scale.is-moving .part {
  visibility: visible;
}

.part {
  will-change: transform;
}

/* ---------- moedas ---------- */
.coin {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(ellipse at 40% 35%, #ffe28a 0%, #f2b33d 45%, #c97a1c 100%);
  box-shadow: 0 0 0 0.09cqw #4a1d08;
  opacity: 0;
}

.coins.is-hover .coin:first-child {
  opacity: 1;
  animation: coinWobble 0.9s ease-in-out infinite;
}

.coins.is-jumping .coin {
  opacity: 1;
  animation: coinHop 1.05s cubic-bezier(0.3, 0, 0.7, 1) both;
}

@keyframes coinWobble {
  0%,
  100% {
    transform: rotate(0) translateY(0);
  }
  30% {
    transform: rotate(-7deg) translateY(-8%);
  }
  60% {
    transform: rotate(6deg) translateY(0);
  }
}

/* sobe girando (scaleX vira a moeda de lado), cai no lugar e some na pilha */
@keyframes coinHop {
  0% {
    transform: translate(0, 0) scaleX(1);
    opacity: 1;
  }
  18% {
    transform: translate(calc(var(--drift) * 0.4), calc(var(--hop) * -0.8)) scaleX(-0.2);
  }
  36% {
    transform: translate(calc(var(--drift) * 0.7), calc(var(--hop) * -1)) scaleX(0.9);
  }
  54% {
    transform: translate(calc(var(--drift) * 0.9), calc(var(--hop) * -0.7)) scaleX(-0.6);
  }
  72% {
    transform: translate(var(--drift), 0) scaleX(0.4);
  }
  80% {
    transform: translate(var(--drift), calc(var(--hop) * -0.12)) scaleX(1);
  }
  88% {
    transform: translate(var(--drift), 0) scaleX(1);
    opacity: 1;
  }
  100% {
    transform: translate(var(--drift), 0) scaleX(1);
    opacity: 0;
  }
}

/* ---------- alaúde ---------- */
.lute {
  position: absolute;
  overflow: visible;
  pointer-events: none;
}

.string {
  stroke: rgba(255, 232, 180, 0.9);
  stroke-width: 1.6;
  stroke-linecap: round;
  opacity: 0;
  transform-box: fill-box;
  transform-origin: center;
}

.lute.is-hover .string {
  opacity: 0.55;
  animation: stringTremble 0.18s linear infinite;
}

.lute.is-strummed .string {
  animation: stringVibrate 1.5s linear both;
}

@keyframes stringTremble {
  0%,
  100% {
    transform: translateX(-0.4px);
  }
  50% {
    transform: translateX(0.4px);
  }
}

/* vai e volta rápido, cada vez menor, e a corda "pintada" por baixo reaparece */
@keyframes stringVibrate {
  0% {
    opacity: 1;
    transform: translateX(0);
    filter: blur(0);
  }
  4% {
    transform: translateX(-2.6px);
    filter: blur(0.8px);
  }
  8% {
    transform: translateX(2.4px);
  }
  12% {
    transform: translateX(-2.1px);
  }
  16% {
    transform: translateX(1.9px);
  }
  22% {
    transform: translateX(-1.6px);
  }
  28% {
    transform: translateX(1.3px);
  }
  36% {
    transform: translateX(-1px);
  }
  46% {
    transform: translateX(0.8px);
    opacity: 0.85;
  }
  58% {
    transform: translateX(-0.5px);
  }
  72% {
    transform: translateX(0.3px);
    filter: blur(0.3px);
  }
  100% {
    transform: translateX(0);
    opacity: 0;
    filter: blur(0);
  }
}

/* ---------- livro ---------- */
.shop-book {
  position: absolute;
  inset: 0;
}

.book-leaf {
  opacity: 0;
  backface-visibility: visible;
  transform-style: preserve-3d;
}

.shop-book.is-hover .book-leaf {
  opacity: 1;
  transform: scaleX(0.95) translateY(-5%) skewY(-2deg);
  transition: transform 0.35s ease-out;
}

.shop-book.is-turning .book-leaf {
  opacity: 1;
  animation: pageTurn 0.9s cubic-bezier(0.45, 0, 0.55, 1) both;
}

/*
 * A folha sobe, fica em pé sobre o lombo (estreita e alta: vista de lado) e deita do outro lado, mais escura de
 * costas. Em 2D (escala em volta do lombo): uma rotação 3D de verdade projetaria a folha para fora do livro, que
 * está pintado em perspectiva.
 */
@keyframes pageTurn {
  0% {
    transform: scaleX(1) scaleY(1) translateY(0) skewY(0);
    filter: brightness(1);
  }
  28% {
    transform: scaleX(0.6) scaleY(1.5) translateY(-22%) skewY(-8deg);
    filter: brightness(1.06);
  }
  50% {
    transform: scaleX(0.1) scaleY(2.2) translateY(-30%) skewY(0);
    filter: brightness(0.95);
  }
  72% {
    transform: scaleX(-0.6) scaleY(1.5) translateY(-22%) skewY(8deg);
    filter: brightness(0.84);
  }
  92% {
    transform: scaleX(-1) scaleY(1) translateY(0) skewY(0);
    filter: brightness(0.88);
    opacity: 1;
  }
  100% {
    transform: scaleX(-1) scaleY(1) translateY(0) skewY(0);
    filter: brightness(0.88);
    opacity: 0;
  }
}

.hit {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}

.hit:focus-visible {
  outline: 2px dashed rgba(255, 220, 150, 0.7);
  outline-offset: 2px;
}
</style>
