<template>
  <div class="scene" aria-hidden="true">
    <div class="scene-wall" />
    <div class="scene-floor" />
  </div>
</template>

<!-- Cenário do palco do combate: parede de pedra com duas tochas, chão de lajes e vinheta. Fica atrás dos lutadores;
     a altura do chão vem de `--floor` no palco. -->

<style scoped>
.scene {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}
.scene-wall,
.scene-floor {
  position: absolute;
  left: 0;
  right: 0;
}
.scene-wall {
  top: 0;
  bottom: var(--floor);
  background:
    radial-gradient(ellipse 34% 60% at 8% 34%, rgba(255, 176, 92, 0.2), transparent 70%),
    radial-gradient(ellipse 34% 60% at 92% 34%, rgba(255, 176, 92, 0.2), transparent 70%),
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.28) 0 2px, transparent 2px 26px),
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.2) 0 2px, transparent 2px 52px),
    linear-gradient(180deg, #1b1612 0%, #2d241d 70%, #352a21 100%);
}
/* as chamas: um ponto quente que respira, sem tingir o resto da cena */
.scene-wall::before,
.scene-wall::after {
  content: '';
  position: absolute;
  top: 26%;
  width: 10px;
  height: 16px;
  border-radius: 50% 50% 40% 40%;
  background: radial-gradient(circle at 50% 70%, #fff3c4 0 25%, #ffb347 45%, rgba(255, 120, 40, 0) 75%);
  animation: torch 1.8s ease-in-out infinite alternate;
}
.scene-wall::before {
  left: calc(8% - 5px);
}
.scene-wall::after {
  right: calc(8% - 5px);
  animation-delay: -0.7s;
}
.scene-floor {
  bottom: 0;
  height: var(--floor);
  background:
    linear-gradient(180deg, rgba(255, 214, 160, 0.16) 0 1px, transparent 1px),
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.25) 0 2px, transparent 2px 64px),
    linear-gradient(180deg, #4a3a2d 0%, #2a2019 100%);
}
/* vinheta: escurece as bordas e prende o olhar no meio da luta */
.scene::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 75% 85% at 50% 60%, transparent 55%, rgba(0, 0, 0, 0.55) 100%);
}

@keyframes torch {
  from {
    opacity: 0.75;
    transform: scale(0.92);
  }
  to {
    opacity: 1;
    transform: scale(1.08) translateY(-1px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .scene-wall::before,
  .scene-wall::after {
    animation: none;
  }
}
</style>
