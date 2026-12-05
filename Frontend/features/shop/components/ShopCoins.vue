<template>
  <!--
    Moedas do balcão, desenhadas como as da pintura (discos deitados, aro grosso e traço escuro). Paradas, não
    aparecem. Com o mouse em cima, o monte cintila aqui e ali; no clique, algumas moedas saltam do monte girando,
    batem na mesa, dão um pulinho, rodopiam até deitar e somem na pintura.
  -->
  <canvas ref="canvas" class="shop-coins-fx" :style="BOX_STYLE" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { shopBoxStyle } from '~/features/shop/composables/useShopScene';
import {
  COIN,
  COIN_GLINTS,
  coinAt,
  coinLook,
  coinTossSeconds,
  glintAt,
  makeCoinToss,
  type CoinState,
} from '~/features/shop/composables/useCounterFx';

const props = defineProps<{ hover: boolean }>();
const emit = defineEmits<{ (e: 'done'): void }>();

/** canvas: o monte, a mesa em volta e o alto do salto */
const BOX = { x: 840, y: 1250, w: 340, h: 310 };
const BOX_STYLE = shopBoxStyle(BOX);
const canvas = ref<HTMLCanvasElement | null>(null);

// cores tiradas das moedas pintadas
const FACE = '#fbb03e';
const FACE_TAILS = '#e3912f';
const RING = '#d9862c';
const SHINE = '#ffd679';
const RIM = '#ab5a26';
const OUTLINE = '#3e1204';

let coins = makeCoinToss();
let tossSeconds = coinTossSeconds(coins);
let raf = 0;
let start = 0;
let tossStart = -1;
let hoverAmount = 0;
let lastNow = 0;
let tosses = 0;
const tossing = ref(false);

function drawCoin(ctx: CanvasRenderingContext2D, s: CoinState) {
  if (s.alpha <= 0) return;
  const look = coinLook(s.tilt);
  const rx = COIN.r;
  const ry = COIN.r * look.squash;
  const d = look.rim;
  ctx.save();
  ctx.globalAlpha = s.alpha;
  ctx.translate(s.x, s.y);
  ctx.rotate(s.roll);
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUTLINE;
  // aro: a elipse de baixo e a faixa que liga as duas faces
  ctx.beginPath();
  ctx.ellipse(0, d, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = RIM;
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-rx, Math.min(0, d), rx * 2, Math.abs(d));
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.lineTo(-rx, d);
  ctx.moveTo(rx, 0);
  ctx.lineTo(rx, d);
  ctx.stroke();
  // face
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = look.heads ? FACE : FACE_TAILS;
  ctx.fill();
  ctx.stroke();
  if (ry > 2.5) {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = RING;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.68, ry * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();
    // o brilho pintado: um arco claro no alto da face
    ctx.strokeStyle = SHINE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.8, ry * 0.75, 0, Math.PI * 1.08, Math.PI * 1.62);
    ctx.stroke();
  }
  ctx.restore();
}

/** estrela de quatro pontas, fina, que acende e apaga */
function drawGlint(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  if (k <= 0.02) return;
  const r = 16 * k;
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.2);
  // halo curto em volta do ponto que brilha
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 0.7);
  halo.addColorStop(0, 'rgba(255, 236, 170, 0.75)');
  halo.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff4c8';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.16, y - r * 0.16);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * 0.16, y + r * 0.16);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.16, y + r * 0.16);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - r * 0.16, y - r * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Desenha as moedas `s` s depois do clique (s < 0: nenhuma no ar) e os brilhos do hover no instante `t`. */
function paint(s: number, t: number) {
  const el = canvas.value;
  const ctx = el?.getContext('2d');
  if (!el || !ctx) return;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(el.clientWidth * scale));
  const h = Math.max(1, Math.round(el.clientHeight * scale));
  if (el.width !== w || el.height !== h) {
    el.width = w;
    el.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, el.width, el.height);
  const k = el.width / BOX.w;
  ctx.setTransform(k, 0, 0, k, -BOX.x * k, -BOX.y * k);
  if (s >= 0) {
    // as de trás (mais para cima na mesa) primeiro
    const states = coins.map((c) => coinAt(c, s)).sort((a, b) => a.y - b.y);
    for (const st of states) drawCoin(ctx, st);
  }
  if (hoverAmount > 0)
    for (const g of COIN_GLINTS) drawGlint(ctx, g.x, g.y, glintAt(t, g.delay) * hoverAmount);
}

function frame(now: number) {
  const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
  lastNow = now;
  const t = (now - start) / 1000;
  const target = props.hover ? 1 : 0;
  hoverAmount += (target - hoverAmount) * Math.min(1, dt * 8);
  if (Math.abs(target - hoverAmount) < 0.01) hoverAmount = target;

  const s = tossStart >= 0 ? (now - tossStart) / 1000 : -1;
  if (s >= tossSeconds) {
    tossStart = -1;
    tossing.value = false;
    emit('done');
  }

  paint(tossStart >= 0 ? s : -1, t);

  // nada no ar e sem mouse: o quadro acima já limpou o canvas; o laço para
  if (tossStart < 0 && hoverAmount === 0 && target === 0) {
    raf = 0;
    lastNow = 0;
    return;
  }
  raf = requestAnimationFrame(frame);
}

function run() {
  if (raf) return;
  if (!start) start = performance.now();
  raf = requestAnimationFrame(frame);
}

/** Joga as moedas. Devolve os instantes (s) em que cada uma toca a mesa, para o som; null se já estão no ar. */
function toss(): number[] | null {
  if (tossing.value) return null;
  // cada clique sorteia um jogo diferente
  tosses += 1;
  coins = makeCoinToss(5 + tosses * 7);
  tossSeconds = coinTossSeconds(coins);
  tossing.value = true;
  tossStart = performance.now();
  run();
  return coins.map((c) => c.delay + c.flight);
}

watch(
  () => props.hover,
  (on) => {
    if (on) run();
  },
);

onBeforeUnmount(() => cancelAnimationFrame(raf));

/** Desenha as moedas paradas `s` s depois de um clique; para conferir quadro a quadro. */
function preview(s: number) {
  paint(s, 0);
}

defineExpose({ toss, tossing, preview });
</script>

<style scoped>
.shop-coins-fx {
  position: absolute;
  pointer-events: none;
}
</style>
