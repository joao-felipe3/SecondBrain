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

    <!-- Moedas: o monte cintila no hover; no clique, moedas saltam girando e caem na mesa -->
    <div
      class="coins"
      :class="{ 'is-hover': hovered === 'coins', 'is-jumping': coinsJumping }"
      data-prop="coins"
    >
      <ShopCoins ref="coinsFx" :hover="hovered === 'coins'" @done="coinsJumping = false" />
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

    <!-- Livro: o canto da folha levanta no hover; no clique, a folha vira por cima do lombo -->
    <div
      class="shop-book"
      :class="{ 'is-hover': hovered === 'book', 'is-turning': turning }"
      data-prop="book"
    >
      <ShopBook ref="bookFx" :hover="hovered === 'book'" @done="turning = false" />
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
import { onBeforeUnmount, onMounted, ref } from 'vue';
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
import ShopBook from '~/features/shop/components/ShopBook.vue';
import ShopCoins from '~/features/shop/components/ShopCoins.vue';

const { playScaleSound, playCoinTossSound, playLuteSound, playPaperFlipSound } = useGuildAudio();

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
const coinsFx = ref<InstanceType<typeof ShopCoins> | null>(null);
const coinsJumping = ref(false);

function jumpCoins() {
  const landTimes = coinsFx.value?.toss();
  if (!landTimes) return;
  coinsJumping.value = true;
  playCoinTossSound(landTimes);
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
const bookFx = ref<InstanceType<typeof ShopBook> | null>(null);
const turning = ref(false);

function turnPage() {
  if (turning.value || !bookFx.value?.turn()) return;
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

onMounted(() => {
  // ?propsDebug=1: `__shopBook(p)` e `__shopCoins(s)` desenham a folha e as moedas paradas (para conferir)
  if (new URLSearchParams(window.location.search).has('propsDebug')) {
    const w = window as unknown as Record<string, unknown>;
    w.__shopBook = (p: number) => bookFx.value?.preview(p);
    w.__shopCoins = (t: number) => coinsFx.value?.preview(t);
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(scaleRaf);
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
.part {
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

/* ---------- moedas e livro: desenhados nos seus canvas ---------- */
.coins,
.shop-book {
  position: absolute;
  inset: 0;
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
