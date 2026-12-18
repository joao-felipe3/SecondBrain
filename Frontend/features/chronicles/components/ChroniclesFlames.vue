<template>
  <!-- Chamas animadas sobre as duas tochas pintadas do Salão, com o mesmo sprite e a mesma conta do mural
       (`tasks/components/page/MuralFlames.vue`) e do saguão. Só no palco do computador. -->
  <div class="chronicles-flames" aria-hidden="true">
    <div v-for="(f, k) in flames" :key="k" class="flame" :style="f">
      <div class="flame-glow"></div>
      <div class="fire-sprite"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** tochas no palco 2560×1440 (Chronicles-expandido.webp): centro do copo e onde nasce o fogo, dentro dele.
 *  As chamas pintadas foram apagadas da arte (`scripts/chronicles_scene.py`): só este fogo aparece. */
const TORCHES = [
  { x: 507, base: 675 }, // tocha da esquerda
  { x: 2055, base: 675 }, // tocha da direita
];
/** uma chama grande por tocha, como a da sala do Dia: da largura do copo, com a ponta subindo no entalhe
 *  em V do estandarte que fica logo acima (y ≈ 490), sem cobrir o pano. */
const FRAME_HEIGHT = 209;
const STAGE = { width: 2560, height: 1440 };

// os quadros do sprite (128×192) têm a base do fogo em 90/96 da altura e a largura em 64/96
const flames = TORCHES.map((t, k) => {
  const h = FRAME_HEIGHT;
  const top = t.base - h * (90 / 96);
  const w = (h * 64) / 96;
  return {
    left: `${((t.x - w / 2) / STAGE.width) * 100}%`,
    top: `${(top / STAGE.height) * 100}%`,
    width: `${(w / STAGE.width) * 100}%`,
    '--flame-delay': `${((k * 0.37) % 1.1).toFixed(2)}s`,
  };
});
</script>

<style scoped>
.chronicles-flames {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.flame {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 72 / 108;
}
.fire-sprite {
  width: 100%;
  height: 100%;
  background-image: url('~/assets/img/fire-spritesheet-16.png');
  background-size: 1600% 100%;
  background-repeat: no-repeat;
  animation: chroniclesFire 1s steps(16, jump-none) infinite;
  animation-delay: var(--flame-delay, 0s);
  will-change: background-position;
  /* a base do sprite é um bulbo branco: esmaece embaixo, como se o fogo saísse de dentro do copo */
  -webkit-mask-image: linear-gradient(to top, transparent 0%, #000 32%);
  mask-image: linear-gradient(to top, transparent 0%, #000 32%);
}
/* brilho curto: a luz já está pintada na parede; aqui só pulsa um pouco */
.flame-glow {
  position: absolute;
  inset: -40%;
  border-radius: 50%;
  opacity: 0.8;
  background: radial-gradient(
    ellipse at center,
    rgba(255, 180, 60, 0.28) 0%,
    rgba(255, 120, 30, 0.12) 40%,
    transparent 75%
  );
  filter: blur(10px);
  mix-blend-mode: screen;
  will-change: opacity, transform;
  animation: chroniclesGlow 1.5s ease-in-out infinite alternate;
  animation-delay: var(--flame-delay, 0s);
}
@keyframes chroniclesFire {
  from {
    background-position: 0% 0;
  }
  to {
    background-position: 100% 0;
  }
}
@keyframes chroniclesGlow {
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
/* como as tochas do saguão, sem trava de prefers-reduced-motion (o Windows reporta reduce com frequência) */
@media not all and (min-width: 901px) and (min-aspect-ratio: 5/4) {
  .chronicles-flames {
    display: none;
  }
}
</style>
