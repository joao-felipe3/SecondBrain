<template>
  <!-- Poeira boiando na luz das lâmpadas e da tocha do meio, e fagulhas subindo da lareira. As fagulhas têm um canvas
       próprio, do tamanho da lareira: só elas precisam da mistura de luz, que numa tela inteira custa caro. -->
  <canvas ref="canvas" class="shop-particles" aria-hidden="true" />
  <canvas ref="embers" class="shop-embers" :style="embersStyle" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { restedFrame } from '~/composables/scene/restedFrame';
import {
  SHOP_EMBERS,
  SHOP_HEARTH,
  SHOP_IMAGE,
  shopBoxStyle,
} from '~/features/shop/composables/useShopScene';
import { dustAt, emberAt, makeAmbientParticles } from '~/features/shop/composables/useShopParticles';

const canvas = ref<HTMLCanvasElement | null>(null);
const embers = ref<HTMLCanvasElement | null>(null);
const embersStyle = shopBoxStyle(SHOP_EMBERS);
const particles = makeAmbientParticles();
/** cancela o próximo quadro; vazio quando está parado */
let cancel: (() => void) | null = null;
let start = 0;
let observer: ResizeObserver | undefined;

function resize() {
  for (const el of [canvas.value, embers.value]) {
    if (!el) continue;
    // poeira não precisa de nitidez: um pixel de canvas por pixel de tela basta
    el.width = Math.max(1, Math.round(el.clientWidth));
    el.height = Math.max(1, Math.round(el.clientHeight));
  }
}

function frame(now: number) {
  // 30 quadros por segundo bastam para poeira e fagulhas
  cancel = restedFrame(frame);
  const t = (now - start) / 1000;
  drawDust(t);
  drawEmbers(t);
}

function drawDust(t: number) {
  const el = canvas.value;
  const ctx = el?.getContext('2d');
  if (!el || !ctx) return;
  const k = el.width / SHOP_IMAGE.w;
  ctx.clearRect(0, 0, el.width, el.height);
  for (const p of particles.dust) {
    const s = dustAt(p, t);
    if (s.alpha <= 0.01) continue;
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = '#ffe2a8';
    ctx.beginPath();
    ctx.arc(s.x * k, s.y * k, Math.max(0.6, p.size * k), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawEmbers(t: number) {
  const el = embers.value;
  const ctx = el?.getContext('2d');
  if (!el || !ctx) return;
  const k = el.width / SHOP_EMBERS.w;
  ctx.clearRect(0, 0, el.width, el.height);
  for (const p of particles.embers) {
    const s = emberAt(p, t, SHOP_HEARTH);
    if (s.alpha <= 0.01) continue;
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = s.hot ? '#ffd36a' : '#ff7a24';
    ctx.beginPath();
    ctx.arc(
      (s.x - SHOP_EMBERS.x) * k,
      (s.y - SHOP_EMBERS.y) * k,
      Math.max(0.7, p.size * k),
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function play() {
  if (cancel || document.hidden) return;
  cancel = restedFrame(frame);
}

function stop() {
  cancel?.();
  cancel = null;
}

/** aba escondida: nada roda */
function onVisibility() {
  if (document.hidden) stop();
  else play();
}

onMounted(() => {
  start = performance.now();
  resize();
  if (typeof ResizeObserver !== 'undefined' && canvas.value) {
    observer = new ResizeObserver(resize);
    observer.observe(canvas.value);
  }
  document.addEventListener('visibilitychange', onVisibility);
  play();
});

onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<style scoped>
.shop-particles {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

/* a mistura de luz faz a fagulha sumir na frente da chama, em vez de virar uma pinta escura */
.shop-embers {
  position: absolute;
  pointer-events: none;
  mix-blend-mode: screen;
}
</style>
