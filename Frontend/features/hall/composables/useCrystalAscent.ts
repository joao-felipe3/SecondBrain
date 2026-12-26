import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import type { Rect } from '~/composables/scene/useSceneSpace';
import {
  climberAt,
  climbersProgress,
  COLUMN,
  CRYSTAL_CELL,
  CRYSTAL_LIGHTS,
  litAt,
  type Climber,
} from '~/features/hall/composables/crystalAscent';

const CRYSTALS_ART = '/imagens/Caracol-cristais.webp';
/** Comprimento do rastro, em fração da subida. */
const TAIL = 0.17;
const RIBBON_STEPS = 28;
const SPARKS = 26;
const TAU = Math.PI * 2;

const loadImage = (src: string) => {
  const image = new Image();
  image.src = src;
  return image;
};
const ready = (image: HTMLImageElement | null): image is HTMLImageElement =>
  !!image?.complete && image.naturalWidth > 0;

/** Ruído fixo por faísca (0 a 1), para o rastro não tremer de um quadro para o outro. */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Desenha os cristais que sobem a escada em caracol. Só roda enquanto há luz (`reach` > 0). A coluna esconde
 * quem passa por trás dela. Como as outras luzes do Saguão
 * (GuildVfxLayer.css), não para com o prefers-reduced-motion: no Windows sem efeitos de animação a cena sumiria.
 */
export function useCrystalAscent(
  canvas: Ref<HTMLCanvasElement | null>,
  reach: Ref<number>,
  /** Caixa do canvas, em px da arte. */
  box: Rect,
) {
  let crystals: HTMLImageElement | null = null;
  let raf: number | null = null;
  let start: number | null = null;

  function glow(ctx: CanvasRenderingContext2D, c: Climber, radius: number, strength: number) {
    const light = CRYSTAL_LIGHTS[c.stage];
    const halo = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, radius);
    halo.addColorStop(0, `rgba(${light},${strength})`);
    halo.addColorStop(0.45, `rgba(${light},${strength * 0.35})`);
    halo.addColorStop(1, `rgba(${light},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(c.x - radius, c.y - radius, radius * 2, radius * 2);
  }

  /** Rastro: uma fita de luz na mesma volta, que afina e se apaga, com faíscas em volta. */
  function trail(ctx: CanvasRenderingContext2D, u: number, seed: number, now: number, behind: boolean) {
    ctx.lineCap = 'butt';
    // quando o cristal já passou para trás e o rastro ainda está na frente, a fita não pode cobrir o próprio cristal
    const head = climberAt(u);
    const clearance = (28 + 17 * head.stage) * head.scale;
    const onHead = (c: Climber) => Math.hypot(c.x - head.x, c.y - head.y) < clearance;
    for (let i = 0; i < RIBBON_STEPS; i++) {
      const rest = 1 - i / RIBBON_STEPS;
      const from = climberAt(u - (TAIL * i) / RIBBON_STEPS);
      const to = climberAt(u - (TAIL * (i + 1)) / RIBBON_STEPS);
      if (from.depth < 0 !== behind || onHead(from)) continue;
      ctx.globalAlpha = 0.5 * rest ** 1.6 * to.alpha * litAt(from.y, reach.value, box);
      ctx.strokeStyle = `rgb(${CRYSTAL_LIGHTS[from.stage]})`;
      ctx.lineWidth = 3 + 20 * rest;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    for (let i = 1; i <= SPARKS; i++) {
      const c = climberAt(u - (TAIL * 1.15 * i) / SPARKS);
      if (c.depth < 0 !== behind || onHead(c)) continue;
      const n = seed * 50 + i;
      const rest = 1 - i / (SPARKS + 1);
      const twinkle = 0.6 + 0.4 * Math.sin(now / 140 + n * 2.4);
      const spread = 24 + i * 1.8;
      ctx.globalAlpha = rest ** 0.6 * twinkle * c.alpha * litAt(c.y, reach.value, box);
      ctx.fillStyle = noise(n) > 0.5 ? `rgb(${CRYSTAL_LIGHTS[c.stage]})` : '#fff3cf';
      ctx.beginPath();
      ctx.arc(
        c.x + (noise(n + 0.3) - 0.5) * spread * 2,
        c.y + (noise(n + 0.7) - 0.4) * spread * 2,
        2.5 + 4.5 * noise(n + 0.9),
        0,
        TAU,
      );
      ctx.fill();
    }
  }

  function crystal(ctx: CanvasRenderingContext2D, c: Climber, seed: number, now: number) {
    ctx.globalAlpha = c.alpha * litAt(c.y, reach.value, box);
    // atrás da coluna o brilho é cortado por ela: mais fraco, o corte não aparece
    glow(ctx, c, 120 + 90 * c.flash, (0.5 + 0.4 * c.flash) * (c.depth < 0 ? 0.35 : 1));
    if (!ready(crystals)) return;
    const { w, h } = CRYSTAL_CELL;
    ctx.save();
    ctx.translate(c.x, c.y + 6 * Math.sin(now / 420 + seed * 2));
    ctx.rotate(0.13 * Math.sin(now / 610 + seed * 1.7));
    ctx.scale(c.scale, c.scale);
    ctx.drawImage(crystals, c.stage * w, 0, w, h, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function draw(now: number) {
    raf = null;
    const el = canvas.value;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const k = el.width / box.w;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    if (reach.value <= 0) {
      start = null;
      return;
    }
    start ??= now;
    ctx.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
    const climbers = climbersProgress(now - start).map((u, seed) => ({ u, seed, at: climberAt(u) }));
    const paint = (behind: boolean) => {
      for (const { u, seed, at } of climbers) {
        trail(ctx, u, seed, now, behind);
        if (at.depth < 0 === behind) crystal(ctx, at, seed, now);
      }
      ctx.globalAlpha = 1;
    };
    paint(true);
    ctx.clearRect(COLUMN.x, box.y, COLUMN.w, box.h);
    paint(false);
    raf = requestAnimationFrame(draw);
  }

  onMounted(() => {
    crystals = loadImage(CRYSTALS_ART);
  });
  watch(reach, (value) => {
    if (value > 0) raf ??= requestAnimationFrame(draw);
  });
  onUnmounted(() => {
    if (raf !== null) cancelAnimationFrame(raf);
  });
}
