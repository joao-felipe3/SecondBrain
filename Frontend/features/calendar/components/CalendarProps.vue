<template>
  <div class="calendar-props" aria-hidden="true">
    <!--
      Objetos pintados da Sala de Campanhas que ganham vida: janela, ampulheta e estandartes. Ficam entre a
      arte e as chamas. Só a ampulheta responde ao clique; o resto se mexe sozinho, sem realce de contorno.
    -->

    <!-- Janela: o céu vivo fica atrás do chumbo (a máscara é o que não é chumbo) -->
    <div class="window" :style="WINDOW.style">
      <div class="sky-glow" />
      <div class="cloud" />
      <span v-for="star in STARS" :key="star.id" class="star" :style="star.style" />
      <svg class="bird" viewBox="0 0 24 10" :style="WINDOW.bird">
        <path class="wing left" d="M12 6 C9 1 4 1 0 4 C5 3 9 4 12 6Z" />
        <path class="wing right" d="M12 6 C15 1 20 1 24 4 C19 3 15 4 12 6Z" />
      </svg>
    </div>

    <!-- Estandartes: a ponta balança, presa à vara; as faixas se movem um pouco mais quanto mais embaixo -->
    <div
      v-for="banner in BANNERS"
      :key="banner.side"
      class="banner"
      :data-prop="`banner-${banner.side}`"
    >
      <img class="plate" :src="banner.plateSrc" :style="banner.plateStyle" alt="" />
      <div class="cloth" :style="banner.style">
        <span v-for="strip in banner.strips" :key="strip.i" class="strip" :style="strip.style" />
      </div>
    </div>

    <CalendarHourglass />

    <!-- Esfera: o brilho corre pelo latão sozinho; ao clicar, o modelo 3D assume e gira com inércia -->
    <div class="sphere" :class="{ 'is-spinning': spinning, 'is-3d': model3d }" data-prop="sphere">
      <!-- parede limpa: esconde os anéis pintados enquanto o modelo gira -->
      <img class="plate sphere-plate" :src="SPHERE.plateSrc" :style="SPHERE.plateStyle" alt="" />
      <div class="shine" :style="SPHERE.style" />
      <CalendarSphere
        ref="sphereModel"
        @ready="model3d = true"
        @unavailable="webgl = false"
        @end="spinning = false"
      />
      <div
        class="hit round"
        :style="SPHERE.hit"
        @click="spin"
        @mouseenter="sphereModel?.hover(true)"
        @mouseleave="sphereModel?.hover(false)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import {
  artBoxStyle,
  artCqw,
  calendarSpriteUrl,
} from '~/features/calendar/composables/useCalendarScene';
import { SPIN } from '~/features/calendar/composables/useArmillary';
import sprites from '~/features/calendar/data/calendar-sprites.json';
import CalendarHourglass from '~/features/calendar/components/CalendarHourglass.vue';
import CalendarSphere from '~/features/calendar/components/CalendarSphere.vue';

const { playSphereSpinSound } = useGuildAudio();

// ---------- janela ----------
/** Posições fixas (sem Math.random: igual no servidor e no cliente), dentro do vidro */
const STARS = Array.from({ length: 16 }, (_, i) => {
  const w = sprites.window;
  const x = ((i * 53) % 91) / 91;
  const y = (((i * 37) % 71) / 71) * 0.62;
  return {
    id: i,
    style: {
      left: `${(x * 94 + 3).toFixed(1)}%`,
      top: `${(y * 100 + 3).toFixed(1)}%`,
      width: artCqw(2.5 + (i % 3)),
      height: artCqw(2.5 + (i % 3)),
      '--dur': `${(2.2 + (i % 5) * 0.7).toFixed(1)}s`,
      '--delay': `-${((i * 0.83) % 4).toFixed(2)}s`,
    } as Record<string, string>,
  };
});

const WINDOW = {
  style: {
    ...artBoxStyle(sprites.window),
    maskImage: `url('${calendarSpriteUrl('window-sky')}')`,
    WebkitMaskImage: `url('${calendarSpriteUrl('window-sky')}')`,
  },
  bird: { width: artCqw(34), top: '34%' },
};

// ---------- estandartes ----------
const STRIPS = 10;
const BANNERS = (['left', 'right'] as const).map((side, bannerIndex) => {
  const b = sprites.banners[side];
  const url = calendarSpriteUrl(`banner-${side}`);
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
        // quanto mais embaixo, mais a faixa vai e volta
        '--amp': artCqw(0.4 + (i / (STRIPS - 1)) ** 1.5 * 6.5),
        '--delay': `-${(i * 0.42 + bannerIndex * 1.7).toFixed(2)}s`,
      } as Record<string, string>,
    };
  });
  return {
    side,
    strips,
    style: artBoxStyle(b),
    plateStyle: artBoxStyle(b.plate),
    plateSrc: calendarSpriteUrl(`banner-${side}-plate`),
  };
});

// ---------- esfera ----------
const sp = sprites.sphere;
const SPHERE = {
  style: {
    ...artBoxStyle(sp),
    maskImage: `url('${calendarSpriteUrl('sphere-brass')}')`,
    WebkitMaskImage: `url('${calendarSpriteUrl('sphere-brass')}')`,
  },
  plateSrc: calendarSpriteUrl('sphere-plate'),
  plateStyle: artBoxStyle(sprites.spherePlate),
  // área do mouse: o círculo dos anéis
  hit: artBoxStyle({
    x: sp.x + sp.circle[0]! - sp.circle[2]!,
    y: sp.y + sp.circle[1]! - sp.circle[2]!,
    w: sp.circle[2]! * 2,
    h: sp.circle[2]! * 2,
  }),
};

const sphereModel = ref<InstanceType<typeof CalendarSphere> | null>(null);
const webgl = ref(true);
const spinning = ref(false);
/** o modelo 3D está pronto: a parede limpa esconde os anéis pintados */
const model3d = ref(false);
let spinTimer: ReturnType<typeof setTimeout> | undefined;

function spin() {
  if (spinning.value) return;
  spinning.value = true;
  playSphereSpinSound();
  if (webgl.value && sphereModel.value?.spin()) {
    return;
  }
  // plano B (sem WebGL): só o brilho corre pelo latão
  spinTimer = setTimeout(() => (spinning.value = false), SPIN.seconds * 1000);
}

onBeforeUnmount(() => clearTimeout(spinTimer));
</script>

<!--
  Sem trava de prefers-reduced-motion, como as chamas e as outras salas: no Windows com os efeitos de
  animação desligados o navegador reporta reduce e nada se mexeria.
-->
<style scoped>
.calendar-props {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.plate {
  position: absolute;
  max-width: none;
  user-select: none;
}

.plate {
  display: block;
}

/* ---------- janela ---------- */
.window {
  position: absolute;
  overflow: hidden;
  mask-size: 100% 100%;
  -webkit-mask-size: 100% 100%;
}

.sky-glow {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at 50% 78%,
    rgba(255, 170, 110, 0.9) 0%,
    rgba(255, 120, 150, 0.35) 45%,
    transparent 75%
  );
  mix-blend-mode: screen;
  opacity: 0.18;
  animation: skyBreath 7s ease-in-out infinite;
}

.cloud {
  position: absolute;
  top: 38%;
  left: -40%;
  width: 70%;
  height: 12%;
  border-radius: 50%;
  background: radial-gradient(
    ellipse,
    rgba(255, 190, 200, 0.5) 0%,
    rgba(210, 130, 170, 0.22) 55%,
    transparent 75%
  );
  filter: blur(0.35cqw);
  animation: cloudDrift 70s linear infinite;
}

.star {
  position: absolute;
  border-radius: 50%;
  background: #fff6d8;
  box-shadow: 0 0 0.25cqw #fff6d8;
  opacity: 0;
  animation: twinkle var(--dur) ease-in-out infinite;
  animation-delay: var(--delay);
}

.bird {
  position: absolute;
  left: 0;
  height: auto;
  fill: #1c1030;
  opacity: 0;
  animation: birdFly 34s linear 6s infinite;
}

.bird .wing {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  animation: flap 0.45s ease-in-out infinite;
}

.bird .wing.right {
  animation-direction: alternate-reverse;
}

@keyframes skyBreath {
  0%,
  100% {
    opacity: 0.1;
  }
  50% {
    opacity: 0.3;
  }
}

@keyframes cloudDrift {
  to {
    transform: translateX(260%);
  }
}

@keyframes twinkle {
  0%,
  100% {
    opacity: 0;
    transform: scale(0.6);
  }
  45% {
    opacity: 0.95;
    transform: scale(1);
  }
}

/* cruza o vidro de um lado ao outro em cerca de 6 s e some até a próxima vez */
@keyframes birdFly {
  0% {
    opacity: 0;
    transform: translate(310%, 0) scale(1);
  }
  2% {
    opacity: 0.85;
  }
  15% {
    opacity: 0.85;
    transform: translate(-130%, -90%) scale(0.8);
  }
  17%,
  100% {
    opacity: 0;
    transform: translate(-130%, -90%) scale(0.8);
  }
}

@keyframes flap {
  from {
    transform: scaleY(1);
  }
  to {
    transform: scaleY(-0.55);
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
  animation: sway 5.2s ease-in-out infinite;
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

/* ---------- esfera ---------- */
.shine {
  position: absolute;
  background: linear-gradient(105deg, transparent 38%, rgba(255, 226, 150, 0.6) 50%, transparent 62%)
    120% 0 / 320% 100% no-repeat;
  mix-blend-mode: screen;
  mask-size: 100% 100%;
  -webkit-mask-size: 100% 100%;
  opacity: 0.6;
  animation: sweep 6s ease-in-out infinite;
}

.sphere.is-spinning .shine {
  opacity: 0.85;
  /* nome próprio: trocar só a duração da mesma animação a reiniciaria no meio e já acabaria */
  animation: sweepFast 0.55s linear 4;
}

@keyframes sweepFast {
  from {
    background-position: 120% 0;
  }
  to {
    background-position: -20% 0;
  }
}

@keyframes sweep {
  0% {
    background-position: 120% 0;
  }
  55%,
  100% {
    background-position: -20% 0;
  }
}

.sphere-plate {
  opacity: 0;
}

.sphere.is-3d .sphere-plate {
  opacity: 1;
}

/* com o modelo 3D na cena o brilho pintado sai de vez: só transparente, ele continuava redesenhando a página */
.sphere.is-3d .shine {
  display: none;
}

.hit {
  position: absolute;
  pointer-events: auto;
  cursor: pointer;
}

.hit.round {
  border-radius: 50%;
}
</style>
