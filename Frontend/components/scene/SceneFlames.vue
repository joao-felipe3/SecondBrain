<template>
  <!-- Chamas animadas sobre as tochas e velas pintadas de uma sala: o mesmo flipbook de fogo em todas -->
  <div class="scene-flames" aria-hidden="true">
    <div
      v-for="(f, k) in flames"
      :key="k"
      class="flame"
      :class="f.kind === 'candle' ? 'is-candle' : 'is-torch'"
      :style="{ ...sceneFlameStyle(f, image), '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s` }"
    >
      <div class="flame-glow" />
      <div class="fire-sprite" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { sceneFlameStyle, type LibraryFlame } from '~/composables/scene/useLibraryScene';

/** As medidas das chamas são em px da imagem. */
defineProps<{ flames: readonly LibraryFlame[]; image: { readonly w: number; readonly h: number } }>();
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped src="~/assets/css/scene-flame.css"></style>
<style scoped>
.scene-flames {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* sem trava de prefers-reduced-motion, como as chamas das outras salas: no Windows com os efeitos de animação
   desligados o navegador reporta reduce e o fogo ficaria parado */
</style>
