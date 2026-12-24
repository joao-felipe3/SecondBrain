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

<style scoped>
.scene-flames {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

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
  animation: sceneFire 1s steps(16, jump-none) infinite;
  animation-delay: var(--flame-delay, 0s);
  will-change: background-position;
}

.is-candle .fire-sprite {
  background-image: url('~/assets/img/candle-spritesheet-16.png');
  animation-duration: 1.25s;
}

/* a base do sprite é um bulbo branco: esmaece embaixo, como se a chama saísse de dentro do copo ou do leito de brasas */
.is-torch .fire-sprite {
  -webkit-mask-image: linear-gradient(to top, transparent 0%, #000 36%);
  mask-image: linear-gradient(to top, transparent 0%, #000 36%);
}

/* brilho curto: a arte já tem a luz pintada; aqui só pulsa */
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
  animation: sceneGlow 1.5s ease-in-out infinite alternate;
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

@keyframes sceneFire {
  from {
    background-position: 0% 0;
  }
  to {
    background-position: 100% 0;
  }
}

@keyframes sceneGlow {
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

/* sem trava de prefers-reduced-motion, como as chamas das outras salas: no Windows com os efeitos de animação
   desligados o navegador reporta reduce e o fogo ficaria parado */
</style>
