<template>
  <!-- Chamas animadas sobre as tochas, velas e a fogueira pintadas: o mesmo flipbook de fogo das outras salas -->
  <div class="day-flames" aria-hidden="true">
    <div
      v-for="(f, k) in DAY_FLAMES"
      :key="k"
      class="flame"
      :class="f.kind === 'candle' ? 'is-candle' : 'is-torch'"
      :style="{ ...dayFlameStyle(f), '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s` }"
    >
      <div class="flame-glow" />
      <div class="fire-sprite" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { DAY_FLAMES, dayFlameStyle } from '~/features/day/composables/useDayScene';
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped src="~/assets/css/scene-flame.css"></style>
<style scoped>
.day-flames {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* sem trava de prefers-reduced-motion, como as chamas das outras salas: no Windows com os efeitos de animação
   desligados o navegador reporta reduce e o fogo ficaria parado */
</style>
