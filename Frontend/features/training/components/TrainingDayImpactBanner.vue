<template>
  <section
    v-if="impact"
    class="expiring-recipes-box training-impact-banner"
    :data-heavy-day="impact.hasHeavyTraining"
    aria-label="Impacto do treino na Energia e capacidade de hoje"
  >
    <div class="cycle-impact-head">
      <h3>⚡ Impacto do treino na Energia de hoje ({{ formatShortDate(impact.date) }})</h3>
      <span class="wing-pill is-open">
        Capacidade mental: {{ Math.round(impact.workCapacityFactor * 100) }}%
      </span>
    </div>

    <p>{{ impact.guidance }}</p>

    <p v-if="impact.hasTraining" class="kitchen-muted">
      Bloco de treino + transição: <strong>{{ impact.reservedMinutes }} min</strong> · Custo estimado de
      Energia: <strong>-{{ impact.energyCost }}</strong>
    </p>

    <p v-if="impact.avoidDeepFocusWindow" class="kitchen-banner is-notice" role="status">
      🛡️ {{ impact.avoidDeepFocusWindow.label }}
    </p>

    <div v-if="impact.isRecoveryOrRestDay" class="editor-footer">
      <button
        type="button"
        class="kitchen-btn is-secondary is-sm"
        :disabled="busy"
        data-action="training-confirm-rest-day"
        @click="emit('confirm-rest-day', impact.date)"
      >
        🌿 Registrar descanso planejado (conta no plano)
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { formatShortDate } from '~/features/home/kitchen.types';
import type { TrainingDayImpact } from '~/features/home/health-review.types';

defineProps<{
  impact: TrainingDayImpact | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  'confirm-rest-day': [date: string];
}>();
</script>
