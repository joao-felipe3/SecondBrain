<template>
  <!--
    Ampulheta da Sala de Campanhas. Um clique a vira de verdade: moldura, vidro e areia giram 180° juntos, com um
    pequeno pulo, e a areia (canvas) passa a cair do lado que ficou em cima. Antes do primeiro clique vale a
    pintura. A simulação (volume, fluxo, virada) está em `useHourglassSand`.
  -->
  <div class="hourglass" :class="{ 'is-used': used }" data-prop="hourglass">
    <img class="plate" :src="PLATE_SRC" :style="plateStyle" alt="" />
    <div ref="body" class="hg-body" :style="bodyStyle">
      <img class="hg-sprite painted" :src="PAINTED_SRC" alt="" />
      <img class="hg-sprite clean" :src="CLEAN_SRC" alt="" />
      <canvas ref="canvas" class="sand" />
    </div>
    <div class="hit" :style="boxStyle" @click="turn" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { artBoxStyle, calendarSpriteUrl } from '~/features/calendar/composables/useCalendarScene';
import {
  createSand,
  type Geometry,
  type SandSim,
  type SandView,
} from '~/features/calendar/composables/useHourglassSand';
import sprites from '~/features/calendar/data/calendar-sprites.json';

const { playHourglassFlipSound } = useGuildAudio();

const hg = sprites.hourglass;
const PAINTED_SRC = calendarSpriteUrl('hourglass');
const CLEAN_SRC = calendarSpriteUrl('hourglass-empty');
const PLATE_SRC = calendarSpriteUrl('hourglass-plate');
const boxStyle = artBoxStyle(hg);
const plateStyle = artBoxStyle(sprites.hourglassPlate);
const bodyStyle = {
  ...boxStyle,
  transformOrigin: `${((hg.center[0]! / hg.w) * 100).toFixed(2)}% ${((hg.center[1]! / hg.h) * 100).toFixed(2)}%`,
};

const body = ref<HTMLDivElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const used = ref(false);

const SAND_LIGHT = '#f7d488';
const SAND = '#e6a84e';
const SAND_DARK = '#b76f2c';

let sim: SandSim | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let raf = 0;
let last = 0;
let observer: ResizeObserver | undefined;

/** areia mais escura quanto mais funda */
function shade(depth: number): string {
  const k = Math.min(1, depth / 45);
  return `rgb(${Math.round(230 - k * 22)},${Math.round(170 - k * 28)},${Math.round(78 - k * 18)})`;
}

function resize() {
  const el = canvas.value;
  if (!el) return;
  const k = Math.max(2, Math.min(5, (window.devicePixelRatio || 1) * (el.clientWidth / hg.w)));
  const width = Math.round(hg.w * k);
  const height = Math.round(hg.h * k);
  if (el.width !== width || el.height !== height) {
    el.width = width;
    el.height = height;
    if (sim) paint(sim.view());
  }
}

/** Uma faixa horizontal de areia, centrada no eixo do vidro */
function row(centerX: number, y: number, width: number, tint: string) {
  if (!ctx || width <= 0) return;
  ctx.fillStyle = tint;
  ctx.fillRect(centerX - width / 2, y, width, 1.15);
}

/**
 * Uma camada de areia em coordenadas da tela, desfazendo `counter` graus do giro do contêiner. Com o giro do
 * próprio vidro (`counter` = o que ele tinha ao começar a virada), a areia gira junto com ele; com o giro todo,
 * ela fica nivelada na tela.
 */
function layer(
  c: CanvasRenderingContext2D,
  geo: Geometry,
  amounts: { top: number; bottom: number; topLevel: number; apex: number },
  counter: number,
  alpha: number,
  stream: { streaming: boolean; grains: ReadonlyArray<{ x: number; y: number }> } | null,
) {
  if (alpha <= 0) return;
  const cx = geo.shape.centerX;
  const neck = geo.neck;
  c.save();
  c.translate(hg.center[0]!, hg.center[1]!);
  c.rotate((-counter * Math.PI) / 180);
  c.translate(-hg.center[0]!, -hg.center[1]!);
  c.globalAlpha = alpha * 0.95;

  // reservatório de cima: superfície plana, com o funil se abrindo no centro enquanto a areia escoa
  if (amounts.top > 0.5) {
    const dip = stream?.streaming ? Math.min(5, amounts.top / 30) : 0;
    for (let y = Math.floor(amounts.topLevel); y < neck; y++) {
      const w = 2 * geo.hw(y);
      const depth = y - amounts.topLevel;
      row(cx, y, w, depth < 1.6 ? SAND_LIGHT : shade(depth));
      if (dip > 0 && depth < dip) {
        const gap = (1 - depth / dip) * Math.min(w * 0.45, 14);
        c.clearRect(cx - gap / 2, y, gap, 1.15);
      }
    }
  }

  // monte de baixo: cone com o vértice sob o fio
  if (amounts.bottom > 0.5) {
    for (let y = Math.max(neck, Math.floor(amounts.apex)); y <= geo.bottomRow; y++) {
      const w = geo.heapWidth(y, amounts.apex);
      const depth = y - amounts.apex;
      row(cx, y, w, depth < 1.6 ? SAND_LIGHT : shade(depth));
      // sombra junto ao vidro
      if (w > 4) {
        c.fillStyle = SAND_DARK;
        c.globalAlpha = alpha * 0.45;
        c.fillRect(cx - w / 2, y, 1, 1.15);
        c.fillRect(cx + w / 2 - 1, y, 1, 1.15);
        c.globalAlpha = alpha * 0.95;
      }
    }
  }

  // fio e grãos
  if (stream) {
    if (stream.streaming) {
      c.fillStyle = SAND;
      c.fillRect(cx - 0.45, geo.shape.neckY - 1, 0.9, Math.max(0, amounts.apex - geo.shape.neckY + 1));
    }
    c.fillStyle = SAND_LIGHT;
    for (const g of stream.grains) c.fillRect(g.x - 0.5, g.y - 0.5, 1, 1.2);
  }
  c.restore();
}

function paint(v: SandView) {
  const el = canvas.value;
  if (!ctx || !sim || !el) return;
  const s = el.width / hg.w;

  // o conjunto todo gira (moldura, vidro e este canvas) e dá um pequeno pulo
  if (body.value) {
    const lift = v.lift;
    body.value.style.transform = `translateY(${(-lift * 4).toFixed(2)}%) rotate(${v.angle.toFixed(2)}deg) scale(${(1 + lift * 0.06).toFixed(3)})`;
  }
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, hg.w, hg.h);

  // só dentro do vidro (pintado, sem girar: este canvas gira junto com ele)
  ctx.save();
  ctx.beginPath();
  hg.glass.forEach(([x, y], i) => (i ? ctx!.lineTo(x!, y!) : ctx!.moveTo(x!, y!)));
  ctx.closePath();
  ctx.clip();

  if (v.old) {
    // a areia que estava gira com o vidro e some enquanto a nova se assenta, já nivelada na tela
    layer(ctx, v.old.geo, v.old, v.base, 1 - v.settle, null);
    layer(ctx, v.geo, v, v.angle, v.settle, { streaming: v.streaming, grains: v.grains });
  } else {
    layer(ctx, v.geo, v, v.angle, 1, { streaming: v.streaming, grains: v.grains });
  }
  ctx.restore();
}

function loop(now: number) {
  if (!sim) return;
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  sim.step(dt);
  paint(sim.view());
  if (sim.busy()) raf = requestAnimationFrame(loop);
  else last = 0;
}

function turn() {
  // a areia recusa o clique enquanto o conjunto ainda está virando
  if (!sim || !sim.flip()) return;
  used.value = true;
  playHourglassFlipSound();
  cancelAnimationFrame(raf);
  last = 0;
  raf = requestAnimationFrame(loop);
}

onMounted(() => {
  const el = canvas.value;
  ctx = el?.getContext('2d') ?? null;
  if (!el || !ctx) return;
  sim = createSand(
    {
      polygon: hg.glass as number[][],
      centerX: hg.centerX,
      neckY: hg.neckY,
      glassTop: hg.glassTop,
      glassBottom: hg.glassBottom,
    },
    [hg.center[0]!, hg.center[1]!],
  );
  resize();
  paint(sim.view());
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize);
    observer.observe(el);
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  observer?.disconnect();
});
</script>

<style scoped>
.plate,
.hg-sprite {
  position: absolute;
  max-width: none;
  user-select: none;
}

.plate {
  display: block;
}

.hg-body {
  position: absolute;
  pointer-events: none;
  will-change: transform;
}

.hg-sprite {
  inset: 0;
  width: 100%;
  height: 100%;
}

/* a pintura (com a areia dela) dá lugar ao vidro limpo no primeiro clique */
.hg-sprite.clean {
  opacity: 0;
  transition: opacity 0.2s linear;
}

.hg-sprite.painted {
  transition: opacity 0.2s linear;
}

.hourglass.is-used .hg-sprite.clean {
  opacity: 1;
}

.hourglass.is-used .hg-sprite.painted {
  opacity: 0;
}

.sand {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  opacity: 0;
  transition: opacity 0.2s linear;
}

.hourglass.is-used .sand {
  opacity: 1;
}

.hit {
  position: absolute;
  pointer-events: auto;
  cursor: pointer;
}
</style>
