<template>
  <!--
    A folha do livro de contas, desenhada no estilo da pintura (pergaminho, traço escuro, linhas de tinta). Parada,
    não aparece: vale a página pintada. Com o mouse em cima, o canto levanta; no clique, a folha enrola a partir do
    canto, passa em pé por cima do lombo, deita na página da esquerda e some na pintura.
  -->
  <canvas ref="canvas" class="shop-book-leaf" :style="BOX_STYLE" aria-hidden="true" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { shopBoxStyle } from '~/features/shop/composables/useShopScene';
import { seeded } from '~/features/shop/composables/useLootBurst';
import {
  BOOK,
  LEAF_STRIPS,
  leafAlpha,
  leafAngle,
  leafHoverAngle,
  leafShape,
  type LeafShape,
} from '~/features/shop/composables/useCounterFx';

const props = defineProps<{ hover: boolean }>();
const emit = defineEmits<{ (e: 'done'): void }>();

const BOX_STYLE = shopBoxStyle(BOOK.box);
const canvas = ref<HTMLCanvasElement | null>(null);

// cores tiradas da página pintada (com a luz quente da sala)
const PAGE_LIT = [247, 169, 90];
const PAGE_SHADE = [201, 118, 47];
const BACK_LIT = [233, 150, 78];
const BACK_SHADE = [176, 98, 40];
const INK = '86, 26, 8';
const OUTLINE = '#4a1606';

/** linhas escritas: 6 linhas, cada uma com "palavras" (trechos de u), sorteadas uma vez */
const LINES = (() => {
  const rand = seeded(23);
  return [0.16, 0.3, 0.44, 0.58, 0.72, 0.86].map((v) => {
    const words: Array<[number, number]> = [];
    let u = 0.1 + rand() * 0.05;
    const end = 0.88 - rand() * 0.12;
    while (u < end) {
      const len = 0.05 + rand() * 0.11;
      words.push([u, Math.min(end, u + len)]);
      u += len + 0.025 + rand() * 0.03;
    }
    return { v, words };
  });
})();

let raf = 0;
let start = 0;
let turnStart = -1;
let hoverAmount = 0;
let lastNow = 0;
const turning = ref(false);

const mix = (a: number[], b: number[], k: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * k)).join(',')})`;
const lerp = (a: [number, number], b: [number, number], k: number): [number, number] => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
];

/** ponto da folha em (u, v): u ao longo da faixa i (0 a 1 dentro dela), v do fundo (0) à frente (1) */
function at(shape: LeafShape, i: number, s: number, v: number): [number, number] {
  const f = lerp(shape.far[i]!, shape.far[i + 1]!, s);
  const n = lerp(shape.near[i]!, shape.near[i + 1]!, s);
  return lerp(f, n, v);
}

function sizeCanvas(el: HTMLCanvasElement) {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(el.clientWidth * scale));
  const h = Math.max(1, Math.round(el.clientHeight * scale));
  if (el.width !== w || el.height !== h) {
    el.width = w;
    el.height = h;
  }
}

function draw(shape: LeafShape, alpha: number) {
  const el = canvas.value;
  const ctx = el?.getContext('2d');
  if (!el || !ctx) return;
  sizeCanvas(el);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, el.width, el.height);
  const k = el.width / BOOK.box.w;
  ctx.setTransform(k, 0, 0, k, -BOOK.box.x * k, -BOOK.box.y * k);
  const drawn = shape.angles.map((a) => a > 0.012);
  if (!drawn.some(Boolean) || alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // sombra da folha levantada na página de baixo (onde ela estava deitada)
  const rf = BOOK.right.far;
  const rn = BOOK.right.near;
  for (let i = 0; i < LEAF_STRIPS; i += 1) {
    const a = shape.angles[i]!;
    if (!drawn[i] || a > Math.PI / 2) continue;
    const u0 = i / LEAF_STRIPS;
    const u1 = (i + 1) / LEAF_STRIPS;
    const sf = BOOK.spineFar;
    const sn = BOOK.spineNear;
    ctx.beginPath();
    ctx.moveTo(sf[0] + rf[0] * u0, sf[1] + rf[1] * u0);
    ctx.lineTo(sf[0] + rf[0] * u1, sf[1] + rf[1] * u1);
    ctx.lineTo(sn[0] + rn[0] * u1, sn[1] + rn[1] * u1);
    ctx.lineTo(sn[0] + rn[0] * u0, sn[1] + rn[1] * u0);
    ctx.closePath();
    ctx.fillStyle = `rgba(70, 22, 4, ${(0.28 * Math.sin(a)).toFixed(3)})`;
    ctx.fill();
  }

  // a folha, faixa por faixa: frente ou verso pelo sentido da faixa na tela, com luz pelo ângulo
  const flatArea = Math.sign(
    BOOK.right.far[0] * (BOOK.spineNear[1] - BOOK.spineFar[1]) -
      BOOK.right.far[1] * (BOOK.spineNear[0] - BOOK.spineFar[0]),
  );
  const facing: boolean[] = [];
  for (let i = 0; i < LEAF_STRIPS; i += 1) {
    const f0 = shape.far[i]!;
    const f1 = shape.far[i + 1]!;
    const n0 = shape.near[i]!;
    const along: [number, number] = [f1[0] - f0[0], f1[1] - f0[1]];
    const across: [number, number] = [n0[0] - f0[0], n0[1] - f0[1]];
    const front = Math.sign(along[0] * across[1] - along[1] * across[0]) === flatArea;
    facing.push(front);
    if (!drawn[i]) continue;
    const a = shape.angles[i]!;
    const lean = Math.sin(a);
    const color = front
      ? mix(PAGE_LIT, PAGE_SHADE, 0.12 + 0.55 * lean)
      : mix(BACK_LIT, BACK_SHADE, 0.25 + 0.5 * lean);
    ctx.beginPath();
    ctx.moveTo(...f0);
    ctx.lineTo(...f1);
    ctx.lineTo(...shape.near[i + 1]!);
    ctx.lineTo(...n0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    // a mesma cor no contorno da faixa fecha as frestas entre uma faixa e outra
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // linhas de tinta: na frente, escuras; no verso, só a sombra do que está escrito do outro lado
  ctx.lineWidth = 1.9;
  for (const line of LINES) {
    for (const [w0, w1] of line.words) {
      for (let i = 0; i < LEAF_STRIPS; i += 1) {
        if (!drawn[i]) continue;
        const u0 = i / LEAF_STRIPS;
        const u1 = (i + 1) / LEAF_STRIPS;
        const a = Math.max(w0, u0);
        const b = Math.min(w1, u1);
        if (b <= a) continue;
        ctx.strokeStyle = `rgba(${INK}, ${facing[i] ? 0.72 : 0.14})`;
        ctx.beginPath();
        ctx.moveTo(...at(shape, i, (a - u0) * LEAF_STRIPS, line.v));
        ctx.lineTo(...at(shape, i, (b - u0) * LEAF_STRIPS, line.v));
        ctx.stroke();
      }
    }
  }

  // contorno: borda do fundo, ponta, borda da frente e a dobra onde a folha sai da página
  const first = drawn.indexOf(true);
  const last = drawn.lastIndexOf(true);
  ctx.beginPath();
  ctx.moveTo(...shape.far[first]!);
  for (let i = first + 1; i <= last + 1; i += 1) ctx.lineTo(...shape.far[i]!);
  for (let i = last + 1; i >= first; i -= 1) ctx.lineTo(...shape.near[i]!);
  ctx.closePath();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function clear() {
  const el = canvas.value;
  const ctx = el?.getContext('2d');
  if (el && ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
  }
}

function frame(now: number) {
  const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
  lastNow = now;
  const t = (now - start) / 1000;
  // o canto levantado entra e sai suave
  const target = props.hover && turnStart < 0 ? 1 : 0;
  hoverAmount += (target - hoverAmount) * Math.min(1, dt * 9);
  if (Math.abs(target - hoverAmount) < 0.01) hoverAmount = target;

  if (turnStart >= 0) {
    const s = (now - turnStart) / 1000;
    const p = s / BOOK.seconds;
    // o canto que já estava levantado no hover é o começo da virada
    const lifted = hoverAmount * (1 - Math.min(1, p * 3));
    draw(
      leafShape((u) => Math.max(leafAngle(p, u), leafHoverAngle(t, u) * lifted)),
      leafAlpha(s),
    );
    if (s >= BOOK.seconds + BOOK.fade) {
      turnStart = -1;
      turning.value = false;
      clear();
      emit('done');
    }
  } else if (hoverAmount > 0 || target > 0) {
    draw(
      leafShape((u) => leafHoverAngle(t, u) * hoverAmount),
      1,
    );
  } else {
    clear();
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

/** Vira a página. Devolve false se uma virada já está acontecendo. */
function turn(): boolean {
  if (turning.value) return false;
  turning.value = true;
  turnStart = performance.now();
  run();
  return true;
}

watch(
  () => props.hover,
  (on) => {
    if (on) run();
  },
);

onBeforeUnmount(() => cancelAnimationFrame(raf));

/** Desenha a folha parada no ponto `p` da virada (0 a 1; acima de 1, sumindo); para conferir quadro a quadro. */
function preview(p: number) {
  const s = p * BOOK.seconds;
  draw(
    leafShape((u) => leafAngle(p, u)),
    leafAlpha(s),
  );
}

defineExpose({ turn, turning, preview });
</script>

<style scoped>
.shop-book-leaf {
  position: absolute;
  pointer-events: none;
}
</style>
