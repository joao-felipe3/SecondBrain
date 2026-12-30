<template>
  <article class="recipe-card workout-ex-card" :data-workout-ex="exIdx">
    <header class="recipe-card-head">
      <div>
        <strong>{{ exercise.name }}</strong>
        <p class="kitchen-muted">
          {{ MUSCLE_LABELS[exercise.muscleGroup] }} · Meta {{ exercise.targetSets }}×{{
            exercise.targetReps
          }}
          · Descanso {{ exercise.restSeconds }}s
          <span v-if="exercise.substitutedFrom"> · Troca de {{ exercise.substitutedFrom }}</span>
        </p>
        <p v-if="suggestion?.lastMark" class="last-mark-pill" data-last-mark="true">
          📌 Última marca: {{ suggestion.lastMark.summary }}
        </p>
      </div>
      <div class="slot-quick-actions">
        <button
          type="button"
          class="kitchen-btn is-ghost is-xs"
          :data-open-pain="exIdx"
          @click="emit('open-pain')"
        >
          🩹 Dor
        </button>
        <button type="button" class="kitchen-btn is-ghost is-xs" @click="emit('remove')">✕</button>
      </div>
    </header>

    <div
      v-if="suggestion && exercise.progressionDecision === 'pending'"
      class="progression-banner"
      data-progression-banner="true"
    >
      <div class="progression-rule-title">⚡ {{ suggestion.ruleLabel }}</div>
      <p class="progression-rule-desc">{{ suggestion.explanation }}</p>
      <div v-if="suggestion.action !== 'hold'" class="slot-quick-actions">
        <button
          type="button"
          class="kitchen-btn is-primary is-xs"
          :data-accept-progression="exIdx"
          @click="emit('accept-progression')"
        >
          ✅ Aceitar sugestão
        </button>
        <button
          type="button"
          class="kitchen-btn is-ghost is-xs"
          :data-dismiss-progression="exIdx"
          @click="emit('dismiss-progression')"
        >
          Manter atual
        </button>
      </div>
    </div>

    <p v-else-if="exercise.progressionDecision === 'accepted'" class="kitchen-muted">
      ✅ Sugestão de progressão aplicada nesta sessão.
    </p>

    <div v-if="substitutes.length > 0" class="slot-context-row">
      <span class="kitchen-muted">Trocar rápido:</span>
      <button
        v-for="sub in substitutes"
        :key="sub"
        type="button"
        class="filter-pill"
        @click="emit('substitute', sub)"
      >
        ⇄ {{ sub }}
      </button>
    </div>

    <div class="sets-table">
      <div class="sets-header">
        <span>#</span>
        <span>Reps</span>
        <span>Carga (kg)</span>
        <span>RPE</span>
        <span>RIR</span>
        <span>Feito</span>
      </div>
      <div
        v-for="(st, sIdx) in exercise.sets"
        :key="sIdx"
        class="sets-row"
        :class="{ 'is-done': st.completed }"
      >
        <span class="set-num">{{ st.setNumber }}</span>
        <input
          :value="st.reps"
          type="number"
          min="0"
          max="500"
          class="kitchen-input set-input"
          :aria-label="`Repetições série ${st.setNumber}`"
          @input="
            emit('update-set', sIdx, { reps: Number(($event.target as HTMLInputElement).value) || 0 })
          "
        />
        <input
          :value="st.weightKg"
          type="number"
          min="0"
          max="1500"
          step="0.5"
          class="kitchen-input set-input"
          :aria-label="`Carga kg série ${st.setNumber}`"
          @input="
            emit('update-set', sIdx, {
              weightKg: Number(($event.target as HTMLInputElement).value) || 0,
            })
          "
        />
        <input
          :value="st.rpe ?? ''"
          type="number"
          min="1"
          max="10"
          step="0.5"
          placeholder="–"
          class="kitchen-input set-input"
          :aria-label="`RPE série ${st.setNumber}`"
          @input="emit('update-set', sIdx, { rpe: parseOptionalNum($event) })"
        />
        <input
          :value="st.rir ?? ''"
          type="number"
          min="0"
          max="10"
          placeholder="–"
          class="kitchen-input set-input"
          :aria-label="`RIR série ${st.setNumber}`"
          @input="emit('update-set', sIdx, { rir: parseOptionalNum($event) })"
        />
        <button
          type="button"
          class="set-done-btn"
          :class="{ 'is-checked': st.completed }"
          :aria-pressed="st.completed"
          :data-toggle-set="`${exIdx}-${sIdx}`"
          @click="emit('toggle-set', sIdx)"
        >
          {{ st.completed ? '✓' : '○' }}
        </button>
      </div>
    </div>

    <div class="slot-quick-actions">
      <button type="button" class="kitchen-btn is-secondary is-xs" @click="emit('add-set')">
        + Série
      </button>
      <button type="button" class="kitchen-btn is-ghost is-xs" @click="emit('start-rest')">
        ⏱️ Descanso ({{ exercise.restSeconds }}s)
      </button>
    </div>
  </article>
</template>

<script setup lang="ts">
import {
  MUSCLE_LABELS,
  type ProgressionSuggestion,
  type WorkoutExerciseLog,
  type WorkoutSetLog,
} from '../training.types';

defineProps<{
  exIdx: number;
  exercise: WorkoutExerciseLog;
  suggestion?: ProgressionSuggestion;
  substitutes: string[];
}>();

const emit = defineEmits<{
  'open-pain': [];
  remove: [];
  'accept-progression': [];
  'dismiss-progression': [];
  substitute: [newName: string];
  'update-set': [setIdx: number, patch: Partial<WorkoutSetLog>];
  'toggle-set': [setIdx: number];
  'add-set': [];
  'start-rest': [];
}>();

function parseOptionalNum(event: Event): number | null {
  const raw = (event.target as HTMLInputElement).value.trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}
</script>
