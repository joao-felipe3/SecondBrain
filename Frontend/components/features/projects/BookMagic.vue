<template>
  <!-- Luz mágica do tomo aberto: um halo quente em volta do livro e um brilho âmbar na dobra das páginas -->
  <div class="book-magic" aria-hidden="true">
    <span class="magic-halo"></span>
    <span class="magic-spine"></span>
  </div>
</template>

<style scoped>
/* fica por cima do livro, mas sem pegar o mouse; o contêiner pai precisa ser `position: relative` */
.book-magic {
  position: absolute;
  inset: 0;
  z-index: 50;
  pointer-events: none;
}

.magic-halo {
  position: absolute;
  inset: 0;
  border-radius: 10px;
  box-shadow:
    0 0 46px 14px rgba(255, 190, 80, 0.62),
    0 0 120px 34px rgba(255, 140, 40, 0.36);
  animation: magicBreath 5.5s ease-in-out infinite;
}

/* multiplica a cor (só tinge o papel), então o texto continua legível por baixo */
.magic-spine {
  position: absolute;
  left: 50%;
  top: 3%;
  bottom: 4%;
  width: 24%;
  transform: translateX(-50%);
  background: radial-gradient(
    ellipse at 50% 50%,
    rgba(255, 176, 60, 0.7),
    rgba(255, 185, 80, 0.28) 48%,
    transparent 74%
  );
  mix-blend-mode: multiply;
  animation: magicBreath 5.5s ease-in-out infinite;
}

@keyframes magicBreath {
  0%,
  100% {
    opacity: 0.6;
  }
  50% {
    opacity: 1;
  }
}
</style>
