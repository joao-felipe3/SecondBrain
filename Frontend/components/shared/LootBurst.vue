<template>
  <!-- Chuva de moedas do loot: a mesma animação do "loot drop" da conclusão (CompletionFeedbackModal), num
       componente só, com posições fixas (sem sorteio na tela). -->
  <div class="loot-burst" aria-hidden="true">
    <span v-for="(style, index) in drops" :key="index" class="loot-coin" :style="style" />
  </div>
</template>

<script setup lang="ts">
const COUNT = 15;

/** Posições em círculo, distâncias e tempos alternados: determinístico, sem `Math.random`. */
const drops = Array.from({ length: COUNT }, (_, index) => {
  const angle = (index / COUNT) * Math.PI * 2;
  const distance = 110 + (index % 4) * 35;
  return {
    '--x': `${Math.round(Math.cos(angle) * distance)}px`,
    '--y': `${Math.round(Math.sin(angle) * distance)}px`,
    '--duration': `${0.7 + (index % 3) * 0.15}s`,
    '--delay': `${index * 0.05}s`,
  } as Record<string, string>;
});
</script>

<style scoped>
.loot-burst {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
  overflow: hidden;
}

.loot-coin {
  position: absolute;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: radial-gradient(circle, #fbbf24, #f59e0b);
  box-shadow: 0 2px 8px rgba(245, 158, 11, 0.6);
  animation: loot-fall var(--duration, 1s) ease-out var(--delay, 0s) forwards;
}

@keyframes loot-fall {
  0% {
    opacity: 1;
    transform: translate(0, 0) scale(1) rotate(0deg);
  }
  100% {
    opacity: 0;
    transform: translate(var(--x, 0), var(--y, 0)) scale(0.3) rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .loot-coin {
    animation: none;
    opacity: 0;
  }
}
</style>
