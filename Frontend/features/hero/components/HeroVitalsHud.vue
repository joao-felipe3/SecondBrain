<template>
  <button
    v-if="bars.length"
    type="button"
    class="vitals-hud"
    :title="label"
    :aria-label="`Abrir os vitais do herói: ${label}`"
    @click="player.openSheet('vitais')"
  >
    <span v-for="bar in bars" :key="bar.vital" class="hud-track" aria-hidden="true">
      <span class="hud-fill" :class="`is-${bar.vital}`" :style="{ width: `${bar.percent}%` }"></span>
    </span>
  </button>
</template>

<script setup lang="ts">
// Barras dos vitais ao lado do retrato; o clique abre a ficha na aba Vitais.
import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { VITAL_INFO, hudVitals } from '~/composables/utils/vitals';
import { usePlayerStore } from '~/stores/player';

const player = usePlayerStore();
const bars = computed(() => hudVitals(currentCharacter.value));
const label = computed(() =>
  bars.value.map((b) => `${VITAL_INFO[b.vital].name} ${b.percent}%`).join(', '),
);
</script>

<style scoped>
.vitals-hud {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  justify-content: center;
  gap: 4px;
  width: 4rem;
  min-height: 2.75rem;
  padding: 0;
  background: none;
  border: none;
  cursor: pointer;
}

.vitals-hud:focus-visible {
  outline: 2px solid var(--guild-gold-glow, hsl(45, 100%, 55%));
  outline-offset: 3px;
}

.hud-track {
  display: block;
  height: 6px;
  overflow: hidden;
  background: hsla(25, 40%, 18%, 0.55);
  border-radius: 3px;
}

.hud-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  transition: width 0.6s ease;
}

.is-hp {
  background: hsl(4, 62%, 48%);
}
.is-energy {
  background: hsl(42, 88%, 50%);
}
.is-sanity {
  background: hsl(262, 45%, 60%);
}
.is-durability {
  background: hsl(205, 35%, 58%);
}

@media (max-width: 640px), (orientation: portrait) {
  .vitals-hud {
    width: 2.2rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hud-fill {
    transition: none;
  }
}
</style>
