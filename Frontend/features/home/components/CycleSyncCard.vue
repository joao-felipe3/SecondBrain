<template>
  <article class="profile-card" aria-label="Integração entre cardápio, ciclo de treino e Energia do dia">
    <h3>🔄 Cardápio × Ciclo de Treino &amp; Energia</h3>

    <div v-if="dayImpact" class="cycle-impact-box" :data-heavy="dayImpact.hasHeavyTraining">
      <div class="cycle-impact-head">
        <strong>Energia e capacidade hoje ({{ formatShortDate(dayImpact.date) }})</strong>
        <span class="wing-pill is-open">
          Capacidade de trabalho: {{ Math.round(dayImpact.workCapacityFactor * 100) }}%
        </span>
      </div>
      <p class="kitchen-muted">{{ dayImpact.guidance }}</p>
      <p v-if="dayImpact.hasTraining" class="kitchen-muted">
        Tempo reservado para treino + transição:
        <strong>{{ dayImpact.reservedMinutes }} min</strong> · Custo estimado de Energia:
        <strong>-{{ dayImpact.energyCost }}</strong>
      </p>
      <p v-if="dayImpact.avoidDeepFocusWindow" class="kitchen-banner is-notice" role="status">
        🛡️ {{ dayImpact.avoidDeepFocusWindow.label }}
      </p>
      <div v-if="dayImpact.isRecoveryOrRestDay" class="editor-footer">
        <button
          type="button"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="confirm-rest-day"
          @click="emit('confirm-rest-day', dayImpact.date)"
        >
          🌿 Confirmar descanso planejado (vale como parte do ciclo)
        </button>
      </div>
    </div>

    <div v-if="cycleSync" class="cycle-sync-block">
      <div class="cycle-prep-callout" :data-prep-level="cycleSync.prepRecommendation.level">
        <strong>
          <template v-if="cycleSync.prepRecommendation.level === 'boost'">
            🍲 Preparo reforçado recomendado (+{{ cycleSync.prepRecommendation.extraPortions }} porções)
          </template>
          <template v-else-if="cycleSync.prepRecommendation.level === 'deload'">
            🌿 Semana leve no ciclo de treino
          </template>
          <template v-else> 📅 Preparo habitual da semana </template>
        </strong>
        <p class="kitchen-muted">{{ cycleSync.prepRecommendation.message }}</p>
      </div>

      <p class="kitchen-muted">{{ cycleSync.summary }}</p>

      <ul v-if="cycleSync.periWorkoutHints.length > 0" class="peri-workout-list">
        <li v-for="hint in cycleSync.periWorkoutHints" :key="hint.sessionId" class="peri-workout-item">
          <div>
            <strong>
              {{ formatShortDate(hint.date) }} · {{ hint.sessionTitle }} ({{
                formatMinuteOfDay(hint.sessionMinute)
              }})
            </strong>
            <p class="kitchen-muted">{{ hint.suggestedAction }}</p>
          </div>
          <span
            class="wing-pill"
            :class="hint.hasPreWorkoutMeal && hint.hasPostWorkoutMeal ? 'is-open' : 'is-soon'"
          >
            {{
              hint.hasPreWorkoutMeal && hint.hasPostWorkoutMeal
                ? 'Pré e pós cobertos'
                : 'Ajustar refeição perto do treino'
            }}
          </span>
        </li>
      </ul>
    </div>

    <div class="ethics-note-box">
      <strong>🌱 Regras do jogo para saúde (Itens 31–33)</strong>
      <p class="kitchen-muted">
        Refeições planejadas alimentam o pilar <strong>Alimentação</strong> da Durabilidade pela
        regularidade, nunca por calorias. Você ganha XP apenas por planejar, preparar, treinar conforme o
        plano e descansar — nunca por comer menos ou perder peso, e sair do plano jamais tira HP nem
        quebra sequência.
      </p>
    </div>
  </article>
</template>

<script setup lang="ts">
import { formatMinuteOfDay, formatShortDate } from '../kitchen.types';
import type { CycleMealSync, TrainingDayImpact } from '../health-review.types';

defineProps<{
  cycleSync: CycleMealSync | null;
  dayImpact: TrainingDayImpact | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  'confirm-rest-day': [date: string];
}>();
</script>
