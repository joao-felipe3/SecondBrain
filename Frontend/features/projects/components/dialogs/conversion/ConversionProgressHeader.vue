<template>
  <div class="forge-progress">
    <div class="forge-progress-top">
      <div>
        <div class="forge-progress-count">
          Pacote {{ Math.min(currentIndex, totalLeafs) }} de {{ totalLeafs }} forjados
        </div>
        <div class="forge-progress-hours">
          {{ accumulatedHours.toFixed(1) }}h forjadas de {{ totalBudgetHours.toFixed(1) }}h
        </div>
      </div>
      <!-- Status como selo de cera: azul forjando, verde concluído, âmbar aguardando -->
      <span class="forge-seal" :class="`forge-seal--${sealColor}`">
        <span class="forge-seal-dot" aria-hidden="true" />
        {{ statusText }}
      </span>
    </div>

    <!-- Régua de bronze: uma divisão por pacote, preenchida em ouro -->
    <div
      class="forge-track"
      role="progressbar"
      :aria-valuenow="Math.round(progressPercentage)"
      aria-valuemin="0"
      aria-valuemax="100"
      :style="{ '--segments': String(Math.max(1, totalLeafs)) }"
    >
      <div class="forge-fill" :style="{ width: `${Math.min(100, progressPercentage)}%` }" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps({
  currentIndex: { type: Number, required: true },
  totalLeafs: { type: Number, required: true },
  accumulatedHours: { type: Number, required: true },
  totalBudgetHours: { type: Number, required: true },
  progressPercentage: { type: Number, required: true },
  statusColor: { type: String, required: true },
  statusText: { type: String, required: true },
});

const sealColor = computed(() =>
  props.statusColor === 'success' ? 'green' : props.statusColor === 'primary' ? 'blue' : 'amber',
);
</script>

<style scoped>
.forge-progress {
  position: sticky;
  top: 0;
  z-index: 5;
  padding: 0.75rem 1rem 0.85rem;
  background: linear-gradient(180deg, hsl(38, 62%, 87%) 0%, hsl(36, 52%, 82%) 100%);
  border-bottom: 1px solid rgba(110, 70, 30, 0.35);
  box-shadow: 0 2px 6px rgba(70, 40, 10, 0.15);
}

.forge-progress-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.6rem;
}

.forge-progress-count {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
  color: var(--guild-parchment-ink);
}

.forge-progress-hours {
  font-size: 0.75rem;
  color: hsl(25, 30%, 35%);
}

.forge-seal {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.2rem 0.7rem 0.2rem 0.35rem;
  border-radius: 999px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.78rem;
  color: hsl(38, 70%, 94%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.25),
    0 1px 3px rgba(40, 15, 5, 0.4);
}

.forge-seal-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background:
    radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.55), transparent 55%), currentColor;
  box-shadow: inset 0 -1px 2px rgba(0, 0, 0, 0.35);
}

.forge-seal--blue {
  background: var(--guild-wax-blue);
}

.forge-seal--green {
  background: var(--guild-wax-green);
}

.forge-seal--amber {
  background: var(--guild-wax-gold);
  color: hsl(30, 60%, 12%);
}

.forge-seal--blue .forge-seal-dot {
  animation: forgeSealPulse 1.2s ease-in-out infinite;
}

.forge-track {
  position: relative;
  height: 12px;
  overflow: hidden;
  border-radius: 6px;
  background: linear-gradient(180deg, hsl(25, 35%, 22%) 0%, hsl(22, 40%, 30%) 100%);
  border: 1px solid hsl(28, 40%, 35%);
  box-shadow: inset 0 2px 3px rgba(0, 0, 0, 0.5);
}

/* divisões entre pacotes, por cima do preenchimento */
.forge-track::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(
    90deg,
    transparent 0,
    transparent calc(100% / var(--segments) - 2px),
    rgba(40, 20, 6, 0.55) calc(100% / var(--segments) - 2px),
    rgba(40, 20, 6, 0.55) calc(100% / var(--segments))
  );
}

.forge-fill {
  height: 100%;
  border-radius: 5px;
  background: linear-gradient(
    180deg,
    hsl(48, 95%, 66%) 0%,
    hsl(40, 85%, 48%) 55%,
    hsl(34, 80%, 38%) 100%
  );
  box-shadow: 0 0 8px rgba(250, 204, 21, 0.55);
  transition: width 0.5s ease;
}

@keyframes forgeSealPulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
</style>
