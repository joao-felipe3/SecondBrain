<template>
  <!-- Guia de respiração em tela cheia: aquecimento do foco (Fase 12) e suspiro fisiológico (Fase 14) -->
  <div class="vfe-overlay vfe-box" :style="motion">
    <div class="vfe-nebula" aria-hidden="true" />

    <header class="vfe-header">
      <h3 class="vfe-title">{{ title }}</h3>
      <p class="vfe-hint">{{ hint }}</p>
    </header>

    <div class="vfe-arena">
      <svg class="vfe-ring-svg" viewBox="0 0 280 280" aria-hidden="true">
        <defs>
          <linearGradient id="vfeGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff4c2" />
            <stop offset="50%" stop-color="#ffd66b" />
            <stop offset="100%" stop-color="#d97706" />
          </linearGradient>
        </defs>
        <circle class="vfe-ring-track" cx="140" cy="140" r="126" />
        <circle
          class="vfe-ring-progress"
          cx="140"
          cy="140"
          r="126"
          stroke="url(#vfeGoldGrad)"
          :stroke-dasharray="CIRCUMFERENCE"
          :stroke-dashoffset="dashOffset"
        />
      </svg>

      <!-- Astrolábio / mandala giratória que floresce na inspiração -->
      <svg class="vfe-mandala-svg" viewBox="0 0 280 280" aria-hidden="true">
        <g class="vfe-orbit-cw">
          <circle class="vfe-arcane-dash" cx="140" cy="140" r="112" />
          <polygon
            class="vfe-arcane-poly"
            points="140,34 215,65 246,140 215,215 140,246 65,215 34,140 65,65"
          />
        </g>
        <g class="vfe-orbit-ccw">
          <polygon
            class="vfe-arcane-star"
            points="140,46 164,116 234,140 164,164 140,234 116,164 46,140 116,116"
          />
          <circle class="vfe-arcane-inner" cx="140" cy="140" r="78" />
        </g>
      </svg>

      <span class="vfe-halo-outer" aria-hidden="true" />
      <span class="vfe-halo-inner" aria-hidden="true" />

      <!-- Centelhas orbitais -->
      <div class="vfe-motes" aria-hidden="true">
        <span v-for="n in 8" :key="n" class="vfe-mote" :style="`--i: ${n}`" />
      </div>

      <span class="vfe-dot-flare" aria-hidden="true" />
      <span class="vfe-dot" aria-hidden="true" />
    </div>

    <div class="vfe-breath">
      <p class="vfe-breath-label" aria-live="polite">{{ label }}</p>
      <p class="vfe-breath-sub">{{ sub }}</p>
      <div class="vfe-cadence" aria-hidden="true">
        <span
          v-for="step in steps"
          :key="step.id"
          class="vfe-cadence-pill"
          :class="{ 'is-active': step.id === phase }"
          >{{ step.text }}</span
        >
      </div>
    </div>

    <div class="vfe-actions"><slot /></div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

export interface BreathStep {
  id: string;
  text: string;
  seconds: number;
  /** Quanto a mandala abre nesta etapa: 0 vazia, 1 cheia. */
  level: number;
}

const props = defineProps<{
  title: string;
  hint: string;
  steps: BreathStep[];
  /** Etapa atual (`id` de um dos passos). */
  phase: string;
  label: string;
  sub: string;
  /** Quanto do exercício já passou, de 0 a 1. */
  progress: number;
}>();

const CIRCUMFERENCE = 2 * Math.PI * 126;
const dashOffset = computed(() => CIRCUMFERENCE * (1 - props.progress));

// nasce fechada, para a primeira inspiração também animar
const opened = ref(false);
let openTimer: ReturnType<typeof setTimeout> | null = null;
onMounted(() => (openTimer = setTimeout(() => (opened.value = true), 30)));
onBeforeUnmount(() => openTimer && clearTimeout(openTimer));

const motion = computed(() => {
  const step = opened.value ? props.steps.find((s) => s.id === props.phase) : undefined;
  return { '--level': step?.level ?? 0, '--breath': `${step?.seconds ?? 0}s` };
});
</script>

<style scoped src="./BreathingScene.css"></style>

<style scoped>
/* os botões vêm de quem usa a cena; :slotted só funciona aqui, não no CSS importado */
:slotted(.vfe-btn),
:slotted(.vfe-btn--ghost) {
  padding: 0.45rem 1rem;
  border-radius: 7px;
  border: 1px solid rgba(212, 175, 55, 0.42);
  background: rgba(255, 255, 255, 0.06);
  color: #f4e4bc;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 0.92rem;
  cursor: pointer;
}

:slotted(.vfe-btn--ghost) {
  border-color: rgba(244, 228, 188, 0.22);
  background: transparent;
  color: rgba(244, 228, 188, 0.8);
}

:slotted(.vfe-btn:hover),
:slotted(.vfe-btn--ghost:hover) {
  border-color: #ffd66b;
  color: #ffd66b;
}

:slotted(.vfe-btn:focus-visible),
:slotted(.vfe-btn--ghost:focus-visible) {
  outline: 2px solid #ffd66b;
  outline-offset: 2px;
}
</style>
