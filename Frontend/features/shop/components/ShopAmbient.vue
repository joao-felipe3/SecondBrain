<template>
  <!--
    A Taverna viva, só decoração (nada aqui recebe o mouse): lâmpadas balançando no gancho com a chama cintilando,
    estandartes ondulando no calor da lareira, chamas das tochas e velas e o fogo da lareira com a luz no chão.
  -->
  <div class="shop-ambient" aria-hidden="true">
    <!-- lâmpadas: a parede refeita atrás, a lanterna balançando e a poça de luz na parede -->
    <div v-for="lamp in LAMPS" :key="lamp.side" class="lamp" :data-prop="`lamp-${lamp.side}`">
      <div class="lamp-pool" :style="lamp.poolStyle" />
      <img class="plate" :src="lamp.plateSrc" :style="lamp.plateStyle" alt="" draggable="false" />
      <div class="lamp-body" :style="lamp.style">
        <img class="lamp-art" :src="lamp.src" alt="" draggable="false" />
        <div class="lamp-glow" :style="lamp.glowStyle" />
      </div>
    </div>

    <!-- estandartes: o alto fica preso à vara; o pano em faixas, mais solto quanto mais embaixo -->
    <div
      v-for="banner in BANNERS"
      :key="banner.name"
      class="banner"
      :data-prop="`banner-${banner.name}`"
    >
      <img class="plate" :src="banner.plateSrc" :style="banner.plateStyle" alt="" draggable="false" />
      <div class="cloth" :style="banner.style">
        <span v-for="strip in banner.strips" :key="strip.i" class="strip" :style="strip.style" />
      </div>
    </div>

    <!-- tochas e velas: o mesmo flipbook de fogo das outras salas -->
    <div
      v-for="(f, k) in SHOP_FLAMES"
      :key="`flame-${k}`"
      class="flame"
      :class="f.kind === 'candle' ? 'is-candle' : 'is-torch'"
      :style="{ ...shopFlameStyle(f), '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s` }"
    >
      <div class="flame-glow" />
      <div class="fire-sprite" />
    </div>

    <!--
      lareira: duas camadas de línguas de fogo (as de trás mais altas e mais vermelhas) e um miolo claro, tudo preso
      à boca da lareira; a grelha e o chão da frente (recortados da pintura) ficam na frente do fogo
    -->
    <div class="hearth" data-prop="hearth">
      <div class="hearth-light" :style="HEARTH.lightStyle" />
      <div class="hearth-floor" :style="HEARTH.floorStyle" />
      <div class="hearth-fire" :style="HEARTH.clip">
        <div class="hearth-core" :style="HEARTH.coreStyle" />
        <div
          v-for="(tongue, i) in HEARTH.tongues"
          :key="`tongue-${i}`"
          class="tongue"
          :class="{ 'is-back': tongue.back }"
          :style="tongue.style"
        >
          <div class="fire-sprite" />
        </div>
        <div class="embers" :style="HEARTH.embersStyle" />
      </div>
      <img
        class="hearth-grate"
        :src="HEARTH.grateSrc"
        :style="HEARTH.grateStyle"
        alt=""
        draggable="false"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  SHOP_FLAMES,
  SHOP_HEARTH,
  SHOP_IMAGE,
  originIn,
  shopBoxStyle,
  shopCqw,
  shopFlameStyle,
  shopSpriteUrl,
} from '~/features/shop/composables/useShopScene';
import sprites from '~/features/shop/data/shop-sprites.json';

// ---------- lâmpadas ----------
const LAMPS = (['left', 'right'] as const).map((side, i) => {
  const lamp = sprites.lamps[side];
  const glowSize = 210;
  const [gx, gy] = lamp.glass as [number, number];
  return {
    side,
    src: shopSpriteUrl(`lamp-${side}`),
    plateSrc: shopSpriteUrl(`lamp-${side}-plate`),
    plateStyle: shopBoxStyle(lamp.plate),
    style: {
      ...shopBoxStyle(lamp),
      transformOrigin: originIn(lamp, lamp.pivot[0]!, lamp.pivot[1]!),
      // períodos diferentes: as duas não balançam juntas
      animationDuration: `${(6.4 + i * 1.7).toFixed(1)}s`,
      animationDelay: `-${(i * 2.3).toFixed(1)}s`,
    },
    // a chama dentro do vidro, em % da caixa da lanterna (balança junto)
    glowStyle: {
      left: `${(((gx - lamp.x - glowSize / 2) / lamp.w) * 100).toFixed(2)}%`,
      top: `${(((gy - lamp.y - glowSize / 2) / lamp.h) * 100).toFixed(2)}%`,
      width: shopCqw(glowSize),
      height: shopCqw(glowSize),
      animationDelay: `-${(i * 0.7).toFixed(1)}s`,
    },
    poolStyle: {
      ...shopBoxStyle({ x: gx - 380, y: gy - 300, w: 760, h: 620 }),
      animationDelay: `-${(i * 0.7).toFixed(1)}s`,
    },
  };
});

// ---------- estandartes ----------
const STRIPS = 9;
const BANNERS = Object.entries(sprites.banners).map(([name, b], bannerIndex) => {
  const url = shopSpriteUrl(`banner-${name}`);
  const area = b.h - (b.top - b.y);
  const height = area / STRIPS;
  const strips = Array.from({ length: STRIPS }, (_, i) => {
    const top = b.top - b.y + i * height;
    return {
      i,
      style: {
        top: `${((top / b.h) * 100).toFixed(3)}%`,
        height: `${(((height + 1.2) / b.h) * 100).toFixed(3)}%`,
        backgroundImage: `url('${url}')`,
        backgroundSize: `100% ${((b.h / (height + 1.2)) * 100).toFixed(2)}%`,
        backgroundPosition: `0 ${((top / (b.h - (height + 1.2))) * 100).toFixed(3)}%`,
        // dentro da taverna não venta: só o ar quente da lareira mexe a ponta
        '--amp': shopCqw(0.3 + (i / (STRIPS - 1)) ** 1.6 * 3.4),
        '--delay': `-${(i * 0.5 + bannerIndex * 1.3).toFixed(2)}s`,
      } as Record<string, string>,
    };
  });
  return {
    name,
    strips,
    style: shopBoxStyle(b),
    plateStyle: shopBoxStyle(b.plate),
    plateSrc: shopSpriteUrl(`banner-${name}-plate`),
  };
});

// ---------- lareira ----------
const H = SHOP_HEARTH;
/** a boca da lareira (px da arte): o fogo não passa daqui para as pedras */
const MOUTH = { x: 3242, y: 1330, w: 326, h: 530 };
/**
 * línguas de fogo: centro, altura e atraso. A base fica atrás das toras e da grelha (esmaece embaixo); as de trás
 * são espelhadas, mais altas e mais vermelhas, e as da frente mais claras.
 */
const TONGUES = [
  { x: 3330, h: 230, k: 1.15, speed: 1.1, delay: 0.5, back: true },
  { x: 3412, h: 345, k: 0.85, speed: 0.95, delay: 0.15, back: true },
  { x: 3492, h: 375, k: 1.05, speed: 1.15, delay: 0.7, back: true },
  { x: 3548, h: 255, k: 0.9, speed: 1.0, delay: 0.35, back: true },
  { x: 3298, h: 165, k: 0.95, speed: 0.8, delay: 0.6, back: false },
  { x: 3362, h: 245, k: 1.25, speed: 0.9, delay: 0, back: false },
  { x: 3452, h: 385, k: 0.95, speed: 0.75, delay: 0.4, back: false },
  { x: 3525, h: 300, k: 1.2, speed: 0.85, delay: 0.85, back: false },
];
const FIRE_BASE = 1768;
const HEARTH = {
  clip: { clipPath: clipInset(MOUTH) },
  tongues: TONGUES.map((t) => {
    // `k` alarga ou estreita a língua (o mesmo desenho não se repete igual lado a lado)
    const w = ((t.h * 64) / 96) * t.k;
    return {
      back: t.back,
      style: {
        ...shopBoxStyle({ x: t.x - w / 2, y: FIRE_BASE - t.h, w, h: t.h }),
        '--flame-delay': `${t.delay}s`,
        '--flame-speed': `${t.speed}s`,
      } as Record<string, string>,
    };
  }),
  coreStyle: shopBoxStyle({ x: 3330, y: 1560, w: 230, h: 220 }),
  grateSrc: shopSpriteUrl('hearth-grate'),
  grateStyle: shopBoxStyle(sprites.hearthGrate),
  lightStyle: shopBoxStyle({ x: H.x - 260, y: H.y - 220, w: H.w + 520, h: H.h + 420 }),
  floorStyle: shopBoxStyle({ x: H.x - 330, y: H.base - 40, w: H.w + 560, h: 260 }),
  embersStyle: shopBoxStyle({ x: 3330, y: 1700, w: 230, h: 90 }),
};

/** recorte (clip-path) do palco que deixa só a caixa `box` visível */
function clipInset(box: { x: number; y: number; w: number; h: number }): string {
  const pct = (v: number) => `${+(v * 100).toFixed(3)}%`;
  const top = box.y / SHOP_IMAGE.h;
  const left = box.x / SHOP_IMAGE.w;
  const right = 1 - (box.x + box.w) / SHOP_IMAGE.w;
  const bottom = 1 - (box.y + box.h) / SHOP_IMAGE.h;
  return `inset(${pct(top)} ${pct(right)} ${pct(bottom)} ${pct(left)})`;
}
</script>

<!--
  Sem trava de prefers-reduced-motion, como as chamas das outras salas: no Windows com os efeitos de animação
  desligados o navegador reporta reduce e nada se mexeria.
-->
<style scoped>
.shop-ambient {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.plate,
.lamp-art {
  position: absolute;
  max-width: none;
  user-select: none;
}

/* ---------- lâmpadas ---------- */
.lamp-body {
  position: absolute;
  animation: lampSwing 6.4s ease-in-out infinite alternate;
  will-change: transform;
}

.lamp-art {
  inset: 0;
  width: 100%;
  height: 100%;
}

@keyframes lampSwing {
  from {
    transform: rotate(-1.1deg);
  }
  to {
    transform: rotate(1.1deg);
  }
}

.lamp-glow {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 220, 140, 0.55) 0%,
    rgba(255, 170, 60, 0.22) 35%,
    transparent 70%
  );
  mix-blend-mode: screen;
  animation: candleFlicker 2.3s steps(1) infinite;
}

.lamp-pool {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(255, 170, 80, 0.16) 0%, transparent 65%);
  mix-blend-mode: screen;
  animation: poolBreath 2.3s ease-in-out infinite;
}

/* cintilar irregular: passos desiguais, sem ritmo de relógio */
@keyframes candleFlicker {
  0% {
    opacity: 0.85;
  }
  11% {
    opacity: 1;
  }
  19% {
    opacity: 0.78;
  }
  34% {
    opacity: 0.95;
  }
  47% {
    opacity: 0.7;
  }
  58% {
    opacity: 1;
  }
  73% {
    opacity: 0.82;
  }
  88% {
    opacity: 0.93;
  }
}

@keyframes poolBreath {
  0%,
  100% {
    opacity: 0.7;
    transform: scale(0.97);
  }
  45% {
    opacity: 1;
    transform: scale(1.03);
  }
}

/* ---------- estandartes ---------- */
.banner .cloth {
  position: absolute;
}

.strip {
  position: absolute;
  left: 0;
  width: 100%;
  background-repeat: no-repeat;
  animation: sway 6.5s ease-in-out infinite;
  animation-delay: var(--delay);
  will-change: transform;
}

@keyframes sway {
  0%,
  100% {
    transform: translateX(calc(var(--amp) * -1));
  }
  50% {
    transform: translateX(var(--amp));
  }
}

/* ---------- tochas e velas (como CalendarFlames) ---------- */
.flame {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 64 / 96;
  transform-origin: center bottom;
}

.fire-sprite {
  width: 100%;
  height: 100%;
  background-image: url('~/assets/img/fire-spritesheet-16.png');
  background-size: 1600% 100%;
  background-repeat: no-repeat;
  animation: shopFire 1s steps(16, jump-none) infinite;
  animation-delay: var(--flame-delay, 0s);
  will-change: background-position;
}

.is-candle .fire-sprite {
  background-image: url('~/assets/img/candle-spritesheet-16.png');
  animation-duration: 1.25s;
}

/* a base do sprite é um bulbo branco: esmaece para a chama sair de dentro da cesta da tocha */
.is-torch .fire-sprite,
.tongue .fire-sprite {
  -webkit-mask-image: linear-gradient(to top, transparent 0%, #000 36%);
  mask-image: linear-gradient(to top, transparent 0%, #000 36%);
}

.flame-glow {
  position: absolute;
  inset: -70%;
  border-radius: 50%;
  background: radial-gradient(
    ellipse at center,
    rgba(255, 180, 60, 0.26) 0%,
    rgba(255, 120, 30, 0.1) 40%,
    transparent 75%
  );
  filter: blur(10px);
  mix-blend-mode: screen;
  will-change: opacity, transform;
  animation: shopGlow 1.5s ease-in-out infinite alternate;
  animation-delay: var(--flame-delay, 0s);
}

.is-torch .flame-glow {
  inset: -40%;
  opacity: 0.8;
}

.is-candle .flame-glow {
  inset: -120%;
  filter: blur(6px);
}

@keyframes shopFire {
  from {
    background-position: 0% 0;
  }
  to {
    background-position: 100% 0;
  }
}

@keyframes shopGlow {
  0% {
    opacity: 0.5;
    transform: scale(0.95);
  }
  50% {
    opacity: 0.85;
    transform: scale(1.05);
  }
  100% {
    opacity: 0.6;
    transform: scale(0.98);
  }
}

/* ---------- lareira ---------- */
.hearth-fire {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.tongue {
  position: absolute;
  opacity: 0.95;
  transform-origin: center bottom;
  animation: tongueLean 3.1s ease-in-out infinite alternate;
  animation-delay: var(--flame-delay, 0s);
}

.tongue .fire-sprite {
  animation-duration: var(--flame-speed, 0.85s);
  /* o sprite é amarelo-claro; o fogo pintado da lareira é laranja vivo: só este sprite puxa para o laranja */
  filter: saturate(1.7) hue-rotate(-8deg);
}

/* as de trás: espelhadas (não repetem o desenho das da frente), mais vermelhas e um pouco mais lentas */
.tongue.is-back {
  opacity: 0.85;
  animation-duration: 3.7s;
}

.tongue.is-back .fire-sprite {
  transform: scaleX(-1);
  animation-duration: calc(var(--flame-speed, 1s) * 1.2);
  filter: saturate(2.1) hue-rotate(-16deg) brightness(0.9);
}

/* miolo do fogo: amarelo quase branco onde as chamas se juntam, pulsando com elas */
.hearth-core {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(
    ellipse 50% 50% at 50% 70%,
    rgba(255, 236, 150, 0.5) 0%,
    rgba(255, 190, 70, 0.25) 40%,
    transparent 72%
  );
  mix-blend-mode: screen;
  animation: hearthFlicker 1.3s steps(1) infinite;
}

.hearth-grate {
  position: absolute;
  max-width: none;
  user-select: none;
  pointer-events: none;
}

@keyframes tongueLean {
  from {
    transform: skewX(-3deg) scaleY(0.95);
  }
  to {
    transform: skewX(3deg) scaleY(1.04);
  }
}

.hearth-light,
.hearth-floor {
  position: absolute;
  border-radius: 50%;
  mix-blend-mode: screen;
}

.hearth-light {
  background: radial-gradient(
    ellipse 50% 50% at 50% 62%,
    rgba(255, 170, 70, 0.32) 0%,
    rgba(255, 120, 40, 0.12) 45%,
    transparent 72%
  );
  animation: hearthFlicker 1.7s steps(1) infinite;
}

.hearth-floor {
  background: radial-gradient(ellipse 50% 40% at 50% 30%, rgba(255, 160, 60, 0.3) 0%, transparent 70%);
  animation: hearthFlicker 1.7s steps(1) infinite;
  animation-delay: -0.4s;
}

@keyframes hearthFlicker {
  0% {
    opacity: 0.8;
  }
  9% {
    opacity: 1;
  }
  21% {
    opacity: 0.72;
  }
  30% {
    opacity: 0.92;
  }
  44% {
    opacity: 0.66;
  }
  52% {
    opacity: 1;
  }
  67% {
    opacity: 0.84;
  }
  79% {
    opacity: 0.95;
  }
  90% {
    opacity: 0.74;
  }
}

/* brasa: a cama de carvão respira entre o laranja e o vermelho */
.embers {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(
    ellipse,
    rgba(255, 120, 30, 0.55) 0%,
    rgba(200, 40, 10, 0.2) 55%,
    transparent 75%
  );
  mix-blend-mode: screen;
  animation: emberBreath 2.6s ease-in-out infinite;
}

@keyframes emberBreath {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}
</style>
