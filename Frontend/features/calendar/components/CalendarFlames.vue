<template>
  <!-- Chamas animadas sobre as tochas e a vela pintadas: o mesmo flipbook de fogo das outras salas -->
  <div class="calendar-flames" aria-hidden="true">
    <div
      v-for="(f, k) in CALENDAR_FLAMES"
      :key="k"
      class="flame"
      :class="f.kind === 'candle' ? 'is-candle' : 'is-torch'"
      :style="{ ...calendarFlameStyle(f), '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s` }"
    >
      <div class="flame-glow" />
      <div class="fire-sprite" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { CALENDAR_FLAMES, calendarFlameStyle } from '~/features/calendar/composables/useCalendarScene';
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped src="~/assets/css/scene-flame.css"></style>
<style scoped>
.calendar-flames {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* sem trava de prefers-reduced-motion, como as chamas das outras salas: no Windows com os efeitos de animação
   desligados o navegador reporta reduce e o fogo ficaria parado */
</style>
