<template>
  <!--
    A luz e o ouro que saem do baú aberto: um facho de raios dourados (CSS, em "screen") e as moedas e faíscas
    (um canvas que só existe durante a explosão). Fica por cima do baú; não recebe clique.
  -->
  <div class="loot-fx" aria-hidden="true">
    <div class="rays" :class="{ 'is-on': lit }" :style="raysStyle" />
    <canvas v-if="bursting" ref="canvas" class="burst" :style="shopBoxStyle(fxBox)" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { shopBoxStyle, type ArtBox } from '~/features/shop/composables/useShopScene';
import {
  LOOT_BURST,
  makeLootBurst,
  particleAt,
  type LootParticle,
} from '~/features/shop/composables/useLootBurst';

const props = defineProps<{
  /** caixa do baú (px da arte) */
  chest: ArtBox | null;
  /** boca do baú, de onde sai a luz (px da arte) */
  mouth: { x: number; y: number } | null;
  /** a luz fica acesa enquanto o baú está aberto */
  lit: boolean;
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
const bursting = ref(false);
let raf = 0;
let particles: LootParticle[] = [];

/** a área das moedas: bem mais larga e mais alta que o baú */
const fxBox = computed<ArtBox>(() => {
  const c = props.chest ?? { x: 0, y: 0, w: 1, h: 1 };
  return { x: c.x - c.w * 1.6, y: c.y - c.h * 3.2, w: c.w * 4.2, h: c.h * 4.6 };
});

const raysStyle = computed(() => {
  if (!props.chest || !props.mouth) return { display: 'none' };
  const size = props.chest.w * 2.6;
  // o palco tem a proporção da arte: uma caixa quadrada em px da arte é quadrada na tela
  return shopBoxStyle({ x: props.mouth.x - size / 2, y: props.mouth.y - size * 0.92, w: size, h: size });
});

/** Solta a explosão de moedas e faíscas (uma por abertura). */
async function burst() {
  if (!props.chest || !props.mouth) return;
  particles = makeLootBurst(props.chest.w, Math.round(props.chest.x));
  cancelAnimationFrame(raf);
  bursting.value = true;
  await nextTick();
  const el = canvas.value;
  const ctx = el?.getContext('2d');
  if (!el || !ctx) {
    bursting.value = false;
    return;
  }
  const box = fxBox.value;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  el.width = Math.max(1, Math.round(el.clientWidth * scale));
  el.height = Math.max(1, Math.round(el.clientHeight * scale));
  const k = el.width / box.w;
  const ox = props.mouth.x - box.x;
  const oy = props.mouth.y - box.y;
  const floor = props.chest.y + props.chest.h - props.mouth.y;
  const start = performance.now();
  const frame = (now: number) => {
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, el.width, el.height);
    let alive = false;
    for (const p of particles) {
      const s = particleAt(p, t, floor);
      if (!s.alive) continue;
      alive = true;
      if (s.alpha <= 0) continue;
      const x = (ox + s.x) * k;
      const y = (oy + s.y) * k;
      ctx.globalAlpha = s.alpha;
      if (p.kind === 'coin') drawCoin(ctx, x, y, (p.size / 2) * k, s.turn);
      else drawSpark(ctx, x, y, p.size * k);
    }
    ctx.globalAlpha = 1;
    if (alive && t < LOOT_BURST.seconds + 0.2) raf = requestAnimationFrame(frame);
    else bursting.value = false;
  };
  raf = requestAnimationFrame(frame);
}

/** moeda pintada: borda escura, face dourada com aro mais claro; achatada pelo giro */
function drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  const rx = Math.max(0.6, r * turn);
  ctx.beginPath();
  ctx.ellipse(x, y, rx + r * 0.16, r * 1.16, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#4a1d08';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = turn > 0.5 ? '#f2b33d' : '#d98a22';
  ctx.fill();
  if (turn > 0.35) {
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.12, y - r * 0.12, rx * 0.55, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd979';
    ctx.fill();
  }
}

function drawSpark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
  g.addColorStop(0, 'rgba(255, 250, 220, 1)');
  g.addColorStop(0.25, 'rgba(255, 214, 110, 0.85)');
  g.addColorStop(1, 'rgba(255, 160, 40, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
  ctx.fill();
}

onBeforeUnmount(() => cancelAnimationFrame(raf));

defineExpose({ burst, bursting });
</script>

<style scoped>
.loot-fx {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.burst {
  position: absolute;
}

/*
 * Facho de luz: raios em leque (gradiente cônico) num cone que sai da boca do baú e some para cima, em "screen"
 * (só clareia). Gira devagar e respira enquanto o baú está aberto.
 */
.rays {
  position: absolute;
  border-radius: 50%;
  opacity: 0;
  transform: scale(0.3);
  transform-origin: 50% 92%;
  transition:
    opacity 0.35s ease-out,
    transform 0.5s cubic-bezier(0.2, 1.4, 0.4, 1);
  background:
    radial-gradient(
      circle at 50% 92%,
      rgba(255, 236, 170, 0.95) 0%,
      rgba(255, 196, 90, 0.55) 9%,
      transparent 26%
    ),
    repeating-conic-gradient(
      from -20deg at 50% 92%,
      rgba(255, 214, 120, 0.55) 0deg 5deg,
      transparent 5deg 13deg
    );
  -webkit-mask-image:
    radial-gradient(ellipse 50% 92% at 50% 92%, #000 0%, rgba(0, 0, 0, 0.6) 45%, transparent 72%),
    linear-gradient(to top, transparent 6%, #000 9%);
  mask-image:
    radial-gradient(ellipse 50% 92% at 50% 92%, #000 0%, rgba(0, 0, 0, 0.6) 45%, transparent 72%),
    linear-gradient(to top, transparent 6%, #000 9%);
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
  mix-blend-mode: screen;
  filter: blur(0.08cqw);
}

.rays.is-on {
  opacity: 1;
  transform: scale(1);
  animation: raysBreath 2.4s ease-in-out infinite;
}

@keyframes raysBreath {
  0%,
  100% {
    filter: blur(0.08cqw) brightness(1);
  }
  50% {
    filter: blur(0.1cqw) brightness(1.25);
  }
}
</style>
