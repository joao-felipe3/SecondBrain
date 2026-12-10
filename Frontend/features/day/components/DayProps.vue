<template>
  <div class="day-props" aria-hidden="true">
    <!-- Estandartes: a ponta balança, presa à vara; as faixas se movem mais quanto mais embaixo -->
    <div
      v-for="banner in BANNERS"
      :key="banner.name"
      class="banner"
      :data-prop="`banner-${banner.name}`"
    >
      <img class="plate" :src="banner.plateSrc" :style="banner.plateStyle" alt="" />
      <div class="cloth" :style="banner.style">
        <span v-for="strip in banner.strips" :key="strip.i" class="strip" :style="strip.style" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { dayBoxStyle, dayCqw, daySpriteUrl } from '~/features/day/composables/useDayScene';
import sprites from '~/features/day/data/day-sprites.json';

const STRIPS = 10;
const NAMES = ['blue', 'red'] as const;

const BANNERS = NAMES.map((name, bannerIndex) => {
  const b = sprites.banners[name];
  const url = daySpriteUrl(`banner-${name}`);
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
        '--amp': dayCqw(0.4 + (i / (STRIPS - 1)) ** 1.5 * 6.5),
        '--delay': `-${(i * 0.42 + bannerIndex * 1.7).toFixed(2)}s`,
      } as Record<string, string>,
    };
  });
  return {
    name,
    strips,
    style: dayBoxStyle(b),
    plateStyle: dayBoxStyle(b.plate),
    plateSrc: daySpriteUrl(`banner-${name}-plate`),
  };
});
</script>

<style scoped>
.day-props {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.plate {
  position: absolute;
  display: block;
  max-width: none;
  user-select: none;
}

.banner .cloth {
  position: absolute;
}

.strip {
  position: absolute;
  left: 0;
  width: 100%;
  background-repeat: no-repeat;
  animation: daySway 5.2s ease-in-out infinite;
  animation-delay: var(--delay);
  will-change: transform;
}

@keyframes daySway {
  0%,
  100% {
    transform: translateX(calc(var(--amp) * -1));
  }
  50% {
    transform: translateX(var(--amp));
  }
}
</style>
