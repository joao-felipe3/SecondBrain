<template>
  <!-- Poeira boiando na luz das lâmpadas e da tocha do meio, e fagulhas subindo da lareira: um canvas só. -->
  <canvas ref="canvas" class="shop-particles" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { SHOP_HEARTH, SHOP_IMAGE } from '~/features/shop/composables/useShopScene';
import { dustAt, emberAt, makeAmbientParticles } from '~/features/shop/composables/useShopParticles';

const canvas = ref<HTMLCanvasElement | null>(null);
const particles = makeAmbientParticles();
let raf = 0;
let start = 0;
let skip = false;
let observer: ResizeObserver | undefined;

function resize() {
  const el = canvas.value;
  if (!el) return;
  // poeira não precisa de nitidez: um pixel de canvas por pixel de tela basta
  el.width = Math.max(1, Math.round(el.clientWidth));
  el.height = Math.max(1, Math.round(el.clientHeight));
}

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  // 30 quadros por segundo bastam para poeira e fagulhas
  skip = !skip;
  if (skip) return;
  const el = canvas.value;
  const ctx = el?.getContext('2d');
  if (!el || !ctx) return;
  const t = (now - start) / 1000;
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
  for (const p of particles.embers) {
    const s = emberAt(p, t, SHOP_HEARTH);
    if (s.alpha <= 0.01) continue;
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = s.hot ? '#ffd36a' : '#ff7a24';
    ctx.beginPath();
    ctx.arc(s.x * k, s.y * k, Math.max(0.7, p.size * k), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function play() {
  if (raf || document.hidden) return;
  raf = requestAnimationFrame(frame);
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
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
  mix-blend-mode: screen;
}
</style>
