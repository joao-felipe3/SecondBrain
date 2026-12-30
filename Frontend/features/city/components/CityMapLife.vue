<template>
  <svg
    :key="place"
    class="city-life"
    :class="`is-${place}`"
    :data-life="place"
    viewBox="0 0 1376 768"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <defs>
      <clipPath id="city-life-shape">
        <polygon :points="CITY_LIFE_SHAPES[place]" />
      </clipPath>
      <clipPath v-for="(flag, i) in HALL_FLAGS" :id="`city-life-flag-${i}`" :key="flag.shape">
        <polygon :points="flag.shape" />
      </clipPath>
      <clipPath id="city-life-arch">
        <polygon :points="GATE_ARCH" />
      </clipPath>
      <clipPath id="city-life-grate">
        <polygon :points="GATE_GRATE" />
      </clipPath>
      <radialGradient id="city-life-warm">
        <stop offset="0" stop-color="#ffd27a" stop-opacity="0.95" />
        <stop offset="0.45" stop-color="#ff9d3c" stop-opacity="0.5" />
        <stop offset="1" stop-color="#ff8a1e" stop-opacity="0" />
      </radialGradient>
    </defs>

    <rect class="life-dim" width="1376" height="768" />
    <polygon class="life-shadow" :points="CITY_LIFE_SHAPES[place]" />

    <g class="life-lift">
      <g clip-path="url(#city-life-shape)">
        <image class="life-cut" :href="art" width="1376" height="768" preserveAspectRatio="none" />

        <template v-if="place === 'gate'">
          <image
            :href="GATE_PATCH"
            x="682.5"
            y="183"
            width="44"
            height="25.5"
            preserveAspectRatio="none"
          />
          <g clip-path="url(#city-life-arch)">
            <g class="life-grate">
              <image
                :href="art"
                width="1376"
                height="768"
                preserveAspectRatio="none"
                clip-path="url(#city-life-grate)"
              />
            </g>
          </g>
        </template>
      </g>

      <polygon class="life-outline" :points="CITY_LIFE_SHAPES[place]" />

      <template v-if="place === 'hall'">
        <g
          v-for="(flag, i) in HALL_FLAGS"
          :key="flag.shape"
          class="life-flag"
          :style="{ transformOrigin: `${flag.pole[0]}px ${flag.pole[1]}px` }"
        >
          <image
            :href="art"
            width="1376"
            height="768"
            preserveAspectRatio="none"
            :clip-path="`url(#city-life-flag-${i})`"
          />
        </g>
      </template>

      <circle
        v-for="(glow, i) in CITY_LIFE_GLOWS[place]"
        :key="i"
        class="life-glow"
        :style="{ animationDelay: `${-i * 0.37}s` }"
        :cx="glow.x"
        :cy="glow.y"
        :r="glow.r"
      />

      <template v-if="place === 'academy'">
        <circle
          v-for="(eye, i) in OWL_EYES"
          :key="i"
          class="life-owl-eye"
          :cx="eye.x"
          :cy="eye.y"
          :r="eye.r"
        />
      </template>

      <template v-if="place === 'plaza'">
        <path v-for="(jet, i) in FOUNTAIN_JETS" :key="jet" class="life-jet" :d="jet" :data-jet="i" />
        <path
          v-for="([x, y], i) in FOUNTAIN_SPARKS"
          :key="i"
          class="life-spark"
          :style="{ animationDelay: `${-i * 0.29}s` }"
          :d="`M${x - 4},${y}h8M${x},${y - 4}v8`"
        />
      </template>
    </g>
  </svg>
</template>

<script setup lang="ts">
import {
  CITY_LIFE_GLOWS,
  CITY_LIFE_SHAPES,
  FOUNTAIN_JETS,
  FOUNTAIN_SPARKS,
  GATE_ARCH,
  GATE_GRATE,
  HALL_FLAGS,
  OWL_EYES,
  type CityLifeId,
} from '../cityMapLife';

defineProps<{ place: CityLifeId; art: string }>();

// ligados por :href para o compilador não tratar o caminho público como módulo
const GATE_PATCH = '/imagens/city/map-patch-gate.webp';
</script>

<style scoped src="./CityMapLife.css"></style>
