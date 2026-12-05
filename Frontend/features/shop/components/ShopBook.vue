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
  leafReveal,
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
const OUTLINE_RGB = '74, 22, 6';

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

/** cor entre `a` e `b`, como "r, g, b" (para montar rgba com transparência) */
const mix = (a: number[], b: number[], k: number) =>
  a.map((v, i) => Math.round(v + (b[i]! - v) * k)).join(', ');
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

/** gradiente da borda do fundo (`a0`) à da frente (`a1`): a folha aparece só onde descolou da página pintada */
function across(
  ctx: CanvasRenderingContext2D,
  p0: [number, number],
  p1: [number, number],
  rgb: string,
  a0: number,
  a1: number,
): CanvasGradient {
  const g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
  g.addColorStop(0, `rgba(${rgb}, ${a0.toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb}, ${a1.toFixed(3)})`);
  return g;
}

/** um pouco além do ponto `b`, na direção de `a` para `b` (as faixas se sobrepõem e não deixam fresta) */
function past(a: [number, number], b: [number, number], by = 0.6): [number, number] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [b[0] + ((b[0] - a[0]) / len) * by, b[1] + ((b[1] - a[1]) / len) * by];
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
  const showFar = shape.farAngles.map(leafReveal);
  const showNear = shape.nearAngles.map(leafReveal);
  const drawn = showFar.map((f, i) => f > 0.01 || showNear[i]! > 0.01);
  if (!drawn.some(Boolean) || alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // sombra da folha levantada na página de baixo (onde ela estava deitada)
  const rf = BOOK.right.far;
  const rn = BOOK.right.near;
  const sf = BOOK.spineFar;
  const sn = BOOK.spineNear;
  for (let i = 0; i < LEAF_STRIPS; i += 1) {
    if (!drawn[i]) continue;
    const af = shape.farAngles[i]!;
    const an = shape.nearAngles[i]!;
    const shade = (a: number) => (a > Math.PI / 2 ? 0 : 0.28 * Math.sin(a));
    const u0 = i / LEAF_STRIPS;
    const u1 = (i + 1) / LEAF_STRIPS;
    const f0: [number, number] = [sf[0] + rf[0] * u0, sf[1] + rf[1] * u0];
    const n0: [number, number] = [sn[0] + rn[0] * u0, sn[1] + rn[1] * u0];
    ctx.beginPath();
    ctx.moveTo(...f0);
    ctx.lineTo(sf[0] + rf[0] * u1, sf[1] + rf[1] * u1);
    ctx.lineTo(sn[0] + rn[0] * u1, sn[1] + rn[1] * u1);
    ctx.lineTo(...n0);
    ctx.closePath();
    ctx.fillStyle = across(ctx, f0, n0, '70, 22, 4', shade(af), shade(an));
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
    const n1 = shape.near[i + 1]!;
    // o sentido pela borda que mais levantou (a outra pode estar ainda deitada)
    const nearLeads = shape.nearAngles[i]! >= shape.farAngles[i]!;
    const along: [number, number] = nearLeads
      ? [n1[0] - n0[0], n1[1] - n0[1]]
      : [f1[0] - f0[0], f1[1] - f0[1]];
    const side: [number, number] = [n0[0] - f0[0], n0[1] - f0[1]];
    const front = Math.sign(along[0] * side[1] - along[1] * side[0]) === flatArea;
    facing.push(front);
    if (!drawn[i]) continue;
    const lean = Math.sin((shape.farAngles[i]! + shape.nearAngles[i]!) / 2);
    const color = front
      ? mix(PAGE_LIT, PAGE_SHADE, 0.12 + 0.55 * lean)
      : mix(BACK_LIT, BACK_SHADE, 0.25 + 0.5 * lean);
    ctx.beginPath();
    ctx.moveTo(...f0);
    ctx.lineTo(...past(f0, f1));
    ctx.lineTo(...past(n0, n1));
    ctx.lineTo(...n0);
    ctx.closePath();
    ctx.fillStyle = across(ctx, f0, n0, color, showFar[i]!, showNear[i]!);
    ctx.fill();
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
        const show = showFar[i]! + (showNear[i]! - showFar[i]!) * line.v;
        if (show <= 0.01) continue;
        ctx.strokeStyle = `rgba(${INK}, ${((facing[i] ? 0.72 : 0.14) * show).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(...at(shape, i, (a - u0) * LEAF_STRIPS, line.v));
        ctx.lineTo(...at(shape, i, (b - u0) * LEAF_STRIPS, line.v));
        ctx.stroke();
      }
    }
  }

  // contorno: bordas do fundo e da frente e a ponta, só onde a folha descolou (a dobra não tem traço)
  ctx.lineWidth = 3.6;
  for (let i = 0; i < LEAF_STRIPS; i += 1) {
    if (!drawn[i]) continue;
    for (const [edge, show] of [
      [shape.far, showFar],
      [shape.near, showNear],
    ] as const) {
      const sa = show[i]!;
      const sb = show[Math.min(LEAF_STRIPS - 1, i + 1)]!;
      if (sa <= 0.01 && sb <= 0.01) continue;
      ctx.strokeStyle = across(ctx, edge[i]!, edge[i + 1]!, OUTLINE_RGB, sa, sb);
      ctx.beginPath();
      ctx.moveTo(...edge[i]!);
      ctx.lineTo(...edge[i + 1]!);
      ctx.stroke();
    }
  }
  const tip = LEAF_STRIPS - 1;
  if (drawn[tip]) {
    ctx.strokeStyle = across(
      ctx,
      shape.far[tip + 1]!,
      shape.near[tip + 1]!,
      OUTLINE_RGB,
      showFar[tip]!,
      showNear[tip]!,
    );
    ctx.beginPath();
    ctx.moveTo(...shape.far[tip + 1]!);
    ctx.lineTo(...shape.near[tip + 1]!);
    ctx.stroke();
  }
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
      leafShape((u, v) => Math.max(leafAngle(p, u, v), leafHoverAngle(t, u, v) * lifted)),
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
      leafShape((u, v) => leafHoverAngle(t, u, v) * hoverAmount),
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
    leafShape((u, v) => leafAngle(p, u, v)),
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
