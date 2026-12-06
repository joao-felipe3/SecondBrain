<template>
  <!-- Biblioteca de loot: o baú vazio, com os jeitos de ganhar o primeiro tesouro. -->
  <div class="ll-empty">
    <svg class="ll-empty-chest" viewBox="0 0 200 170" aria-hidden="true">
      <defs>
        <radialGradient id="ll-empty-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffe2a0" stop-opacity="0.75" />
          <stop offset="45%" stop-color="#ffb84d" stop-opacity="0.25" />
          <stop offset="100%" stop-color="#ffb84d" stop-opacity="0" />
        </radialGradient>
      </defs>
      <!-- a luz fraca que ainda sobe do fundo vazio -->
      <ellipse class="ll-empty-rays" cx="100" cy="76" rx="90" ry="74" fill="url(#ll-empty-glow)" />
      <!-- tampa aberta, vista por dentro -->
      <path d="M38 76 L50 24 Q100 2 150 24 L162 76 Z" fill="#6e3322" stroke="#2a0c06" stroke-width="4" />
      <path d="M50 72 L59 32 Q100 15 141 32 L150 72 Z" fill="#2b0f0d" />
      <path d="M44 76 L56 24" stroke="#c98a3a" stroke-width="7" />
      <path d="M156 76 L144 24" stroke="#c98a3a" stroke-width="7" />
      <!-- boca vazia e corpo -->
      <rect x="40" y="70" width="120" height="14" rx="3" fill="#140505" />
      <rect
        x="32"
        y="78"
        width="136"
        height="72"
        rx="4"
        fill="#7c3a24"
        stroke="#2a0c06"
        stroke-width="4"
      />
      <path d="M44 104 H156 M44 124 H156" stroke="#3a140b" stroke-width="2.5" />
      <rect
        x="28"
        y="74"
        width="144"
        height="13"
        rx="2"
        fill="#c98a3a"
        stroke="#2a0c06"
        stroke-width="3.5"
      />
      <rect
        x="28"
        y="138"
        width="144"
        height="13"
        rx="2"
        fill="#c98a3a"
        stroke="#2a0c06"
        stroke-width="3.5"
      />
      <rect
        x="28"
        y="74"
        width="16"
        height="77"
        rx="2"
        fill="#c98a3a"
        stroke="#2a0c06"
        stroke-width="3.5"
      />
      <rect
        x="156"
        y="74"
        width="16"
        height="77"
        rx="2"
        fill="#c98a3a"
        stroke="#2a0c06"
        stroke-width="3.5"
      />
      <path
        d="M90 86 H110 V102 Q110 110 100 110 Q90 110 90 102 Z"
        fill="#e0a64a"
        stroke="#2a0c06"
        stroke-width="3"
      />
      <rect x="98" y="91" width="4" height="11" rx="2" fill="#2a0c06" />
    </svg>
    <h3 class="ll-empty-title">O baú está vazio</h3>
    <p class="ll-empty-text">
      Aqui ficam os modelos que você guarda das missões. Ao ganhar um butim, use “Guardar o caminho desta
      missão como modelo”.
    </p>
    <ul class="ll-ways">
      <li>
        <span class="ll-way-mark" aria-hidden="true">★★★</span>
        Concluir uma tarefa de dificuldade {{ LOOT_MIN_DIFFICULTY }} ou mais
      </li>
      <li>
        <span class="ll-way-mark" aria-hidden="true">⚑</span>
        Concluir uma tarefa de marco de um projeto
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { LOOT_MIN_DIFFICULTY } from '~/composables/useLoot';
</script>

<style scoped>
/* baú vazio */
.ll-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: auto 0;
  padding: 0.6rem 1rem 1.5rem;
  text-align: center;
}

.ll-empty-chest {
  width: min(230px, 55%);
  filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.55));
  animation: llFloat 5s ease-in-out infinite;
}

.ll-empty-rays {
  animation: llRayPulse 3.6s ease-in-out infinite;
}

@keyframes llFloat {
  50% {
    transform: translateY(-6px);
  }
}

@keyframes llRayPulse {
  50% {
    opacity: 0.45;
  }
}

.ll-empty-title {
  margin: 0.8rem 0 0.2rem;
  font-family: 'IM Fell English SC', 'IM Fell English', serif;
  font-size: 1.9rem;
  font-weight: 400;
  color: var(--gold-hi);
  text-shadow: 0 0 18px rgba(255, 186, 84, 0.45);
}

.ll-empty-text {
  max-width: 34rem;
  margin: 0 0 1.1rem;
  color: var(--ink-soft);
  font-size: 1.1rem;
  font-style: italic;
}

.ll-ways {
  display: grid;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ll-ways li {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.55rem 1.1rem;
  border: 1px solid rgba(240, 196, 106, 0.3);
  border-radius: 10px;
  background: linear-gradient(90deg, rgba(240, 196, 106, 0.12), rgba(0, 0, 0, 0.25));
  font-size: 1.05rem;
  text-align: left;
}

.ll-way-mark {
  min-width: 3.2rem;
  color: var(--gold);
  text-align: center;
  text-shadow: 0 0 8px rgba(255, 190, 90, 0.6);
}

@media (prefers-reduced-motion: reduce) {
  .ll-empty-chest,
  .ll-empty-rays {
    animation: none;
  }
}
</style>
