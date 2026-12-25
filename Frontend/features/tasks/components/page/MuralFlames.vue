<template>
  <div class="mural-flames" aria-hidden="true">
    <div
      v-for="(f, k) in MURAL_FLAMES"
      :key="k"
      class="flame"
      :class="[f.kind === 'candle' ? 'is-candle' : 'is-torch', stateClasses(f)]"
      :style="flameStyle(f, k)"
    >
      <div class="flame-glow"></div>
      <div class="fire-sprite"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Chamas animadas sobre as tochas e velas pintadas na arte do mural (mesmo sprite e mesma conta do
// saguão, `GuildVfxLayer.vue`). Ficam no palco, posicionadas em frações do palco já escalado.
import {
  MURAL_FLAMES,
  flameStageStyle,
  type MuralFlame,
} from '~/features/tasks/composables/useTasksScene';
import type { TorchStates } from '~/features/tasks/composables/useMuralProps';

const props = defineProps<{ torches?: TorchStates }>();

function stateClasses(f: MuralFlame) {
  const state = f.torch ? props.torches?.[f.torch] : undefined;
  return { 'is-out': !!state?.out, 'is-stirred': !!state?.hover && !state.out };
}

function flameStyle(f: MuralFlame, k: number): Record<string, string> {
  return { ...flameStageStyle(f), '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s` };
}
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="~/assets/css/flame-glow.css"></style>
<style scoped>
.mural-flames {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
}

.flame {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  transform-origin: center bottom;
  /* reacender passa um pouco do tamanho antes de assentar */
  transition:
    transform 0.4s cubic-bezier(0.3, 1.6, 0.5, 1),
    opacity 0.25s ease;
}

/* mouse em cima: a chama cresce e clareia */
.flame.is-stirred {
  transform: scale(1.22, 1.3);
}

.flame.is-stirred .fire-sprite {
  animation-duration: 0.7s;
  filter: brightness(1.12);
}

.flame.is-stirred .flame-glow {
  inset: -120%;
}

.flame.is-out {
  opacity: 0;
  transform: scale(0.15);
  transition:
    transform 0.3s ease-in,
    opacity 0.3s ease-in;
}

.is-torch {
  aspect-ratio: 72 / 108;
}

.is-candle {
  aspect-ratio: 14 / 21;
}

.fire-sprite {
  animation-delay: var(--flame-delay, 0s);
}

.is-candle .fire-sprite {
  animation-duration: 1.25s;
}

.is-candle .fire-sprite::before {
  background-image: url('~/assets/img/candle-spritesheet-16.png');
}

/* um pouco mais forte que o das outras salas; o halo é maior, então o borrão embutido é mais curto */
.flame-glow {
  background: radial-gradient(
    ellipse at center,
    rgba(255, 177, 58, 0.262) 0%,
    rgba(255, 172, 56, 0.237) 10%,
    rgba(255, 162, 51, 0.199) 20%,
    rgba(255, 146, 43, 0.159) 30%,
    rgba(255, 125, 32, 0.12) 40%,
    rgba(255, 120, 30, 0.085) 50%,
    rgba(255, 120, 30, 0.051) 60%,
    rgba(255, 120, 30, 0.02) 67%,
    rgba(255, 120, 30, 0) 70.7%
  );
}

.is-candle .flame-glow {
  inset: -110%;
}

/* sem trava de prefers-reduced-motion, como as tochas do saguão: no Windows com "Mostrar animações" desligado
   o navegador reporta reduce e as chamas ficariam congeladas */
</style>
