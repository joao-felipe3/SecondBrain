<template>
  <section class="kitchen-panel" aria-label="Sessão ativa de treino">
    <div v-if="queuedCount > 0 || isOffline" class="training-offline-bar" role="status">
      <span v-if="isOffline"
        >📡 Modo sem internet ativo — rascunho e registros ficam salvos no aparelho.</span
      >
      <span v-if="queuedCount > 0">
        ⏳ {{ queuedCount }}
        {{ queuedCount === 1 ? 'sessão aguardando' : 'sessões aguardando' }} sincronização.
      </span>
    </div>

    <div v-if="restRemainingSec > 0" class="rest-timer-bar" role="timer" aria-live="polite">
      <div class="rest-timer-info">
        <strong>⏱️ Descanso: {{ formatTimer(restRemainingSec) }}</strong>
        <span class="kitchen-muted">de {{ formatTimer(restTotalSec) }}</span>
      </div>
      <div class="rest-timer-actions">
        <button type="button" class="kitchen-btn is-secondary is-xs" @click="emit('add-rest', 15)">
          +15s
        </button>
        <button type="button" class="kitchen-btn is-ghost is-xs" @click="emit('skip-rest')">
          Pular
        </button>
      </div>
    </div>

    <div
      v-if="lastPainGuidance"
      class="pain-guidance-box"
      :class="`is-${lastPainGuidance.level}`"
      role="alert"
    >
      <strong>🛡️ {{ lastPainGuidance.headline }}</strong>
      <p>{{ lastPainGuidance.recommendation }}</p>
      <div
        v-if="lastPainGuidance.suggestedSubstitutes.length > 0 && painTargetIndex !== null"
        class="training-days-pills"
      >
        <button
          v-for="sub in lastPainGuidance.suggestedSubstitutes"
          :key="sub"
          type="button"
          class="kitchen-btn is-secondary is-xs"
          @click="applyPainSubstitute(sub)"
        >
          Trocar por {{ sub }}
        </button>
      </div>
      <p class="pain-disclaimer">{{ lastPainGuidance.disclaimer }}</p>
    </div>

    <template v-if="!draft">
      <div class="kitchen-toolbar">
        <div>
          <h3>Sessão para academia (funciona sem internet)</h3>
          <p class="kitchen-muted">
            Inicie uma sessão planejada da semana ou um treino livre. Cada série marcada salva na hora no
            aparelho.
          </p>
        </div>
        <button
          type="button"
          class="kitchen-btn is-primary"
          data-action="start-freestyle"
          @click="emit('start-freestyle')"
        >
          🏋️ Treino livre agora
        </button>
      </div>

      <div v-if="plannedSessions.length > 0" class="recipes-grid">
        <article v-for="s in plannedSessions" :key="s.id" class="recipe-card">
          <header class="recipe-card-head">
            <div>
              <strong>{{ s.title }}</strong>
              <p class="kitchen-muted">
                {{ formatShortDate(s.date) }} · {{ SESSION_KIND_LABELS[s.kind] }} ·
                {{ s.plannedExercises.length }} exercícios
              </p>
            </div>
            <button
              type="button"
              class="kitchen-btn is-primary is-sm"
              :data-start-planned="s.id"
              @click="emit('start-planned', s)"
            >
              ▶ Iniciar
            </button>
          </header>
        </article>
      </div>
    </template>

    <template v-else>
      <div class="kitchen-toolbar">
        <input
          :value="draft.title"
          type="text"
          class="kitchen-input training-session-title-input"
          aria-label="Nome da sessão ativa"
          @input="emit('update-draft', { title: ($event.target as HTMLInputElement).value })"
        />
        <div class="slot-quick-actions">
          <span class="wing-pill is-open">💾 Salvo offline</span>
          <button type="button" class="kitchen-btn is-ghost is-xs" @click="emit('discard-draft')">
            Descartar
          </button>
          <button
            type="button"
            class="kitchen-btn is-primary is-sm"
            :disabled="busy"
            data-action="finish-workout"
            @click="emit('finish-workout')"
          >
            ✅ Concluir sessão
          </button>
        </div>
      </div>

      <div class="workout-exercises-stack">
        <WorkoutExerciseCard
          v-for="(ex, exIdx) in draft.exercises"
          :key="`${ex.name}-${exIdx}`"
          :ex-idx="exIdx"
          :exercise="ex"
          :suggestion="suggestions[ex.name.toLowerCase()]"
          :substitutes="substitutesFor(ex)"
          @open-pain="openPainForm(exIdx, ex)"
          @remove="removeExercise(exIdx)"
          @accept-progression="emit('accept-progression', exIdx)"
          @dismiss-progression="emit('dismiss-progression', exIdx)"
          @substitute="emit('substitute-exercise', exIdx, $event)"
          @update-set="(sIdx, patch) => updateSet(exIdx, sIdx, patch)"
          @toggle-set="toggleSetDone(exIdx, $event, ex.restSeconds)"
          @add-set="addSet(exIdx)"
          @start-rest="emit('start-rest', ex.restSeconds)"
        />
      </div>

      <form v-if="painTargetIndex !== null" class="recipe-form" @submit.prevent="submitInlinePain">
        <h3>🩹 Registrar dor ou desconforto — {{ painForm.exerciseName }}</h3>
        <div class="editor-grid">
          <label>
            <span>Região</span>
            <select v-model="painForm.bodyArea" class="kitchen-select">
              <option v-for="(label, key) in PAIN_AREA_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>Intensidade</span>
            <select v-model="painForm.severity" class="kitchen-select">
              <option v-for="(label, key) in PAIN_SEVERITY_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>Sensação</span>
            <select v-model="painForm.sensation" class="kitchen-select">
              <option v-for="(label, key) in PAIN_SENSATION_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>O que você fez?</span>
            <select v-model="painForm.actionTaken" class="kitchen-select">
              <option v-for="(label, key) in PAIN_ACTION_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
        </div>
        <div class="editor-footer">
          <button type="button" class="kitchen-btn is-ghost is-sm" @click="painTargetIndex = null">
            Cancelar
          </button>
          <button type="submit" class="kitchen-btn is-primary is-sm" :disabled="busy">
            Registrar com segurança
          </button>
        </div>
      </form>

      <div v-if="catalog.length > 0" class="template-save-form">
        <select v-model="pickExerciseId" class="kitchen-select">
          <option value="">Adicionar exercício do catálogo...</option>
          <option v-for="ex in catalog" :key="ex.id" :value="ex.id">
            {{ ex.name }} ({{ MUSCLE_LABELS[ex.muscleGroup] }})
          </option>
        </select>
        <button
          type="button"
          class="kitchen-btn is-secondary is-sm"
          :disabled="!pickExerciseId"
          @click="addPickedExercise"
        >
          + Exercício
        </button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import {
  MUSCLE_LABELS,
  PAIN_ACTION_LABELS,
  PAIN_AREA_LABELS,
  PAIN_SENSATION_LABELS,
  PAIN_SEVERITY_LABELS,
  SESSION_KIND_LABELS,
  type ActiveWorkoutDraft,
  type ExerciseItem,
  type MicrocycleSession,
  type PainActionTaken,
  type PainBodyArea,
  type PainSafetyGuidance,
  type PainSensation,
  type PainSeverity,
  type ProgressionSuggestion,
  type WorkoutExerciseLog,
  type WorkoutSetLog,
} from '../training.types';
import WorkoutExerciseCard from './WorkoutExerciseCard.vue';

const props = defineProps<{
  draft: ActiveWorkoutDraft | null;
  plannedSessions: MicrocycleSession[];
  catalog: ExerciseItem[];
  suggestions: Record<string, ProgressionSuggestion>;
  lastPainGuidance: PainSafetyGuidance | null;
  restRemainingSec: number;
  restTotalSec: number;
  queuedCount: number;
  isOffline: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  'start-planned': [session: MicrocycleSession];
  'start-freestyle': [];
  'add-exercise': [exercise: ExerciseItem];
  'update-draft': [patch: Partial<ActiveWorkoutDraft>];
  'accept-progression': [index: number];
  'dismiss-progression': [index: number];
  'substitute-exercise': [index: number, newName: string];
  'discard-draft': [];
  'finish-workout': [];
  'start-rest': [seconds: number];
  'add-rest': [delta: number];
  'skip-rest': [];
  'report-pain': [
    payload: {
      bodyArea: PainBodyArea;
      exerciseId?: string | null;
      exerciseName?: string | null;
      severity: PainSeverity;
      sensation: PainSensation;
      actionTaken: PainActionTaken;
      notes?: string;
    },
  ];
}>();

const pickExerciseId = ref('');
const painTargetIndex = ref<number | null>(null);
const painForm = reactive({
  exerciseId: null as string | null,
  exerciseName: '',
  bodyArea: 'shoulder' as PainBodyArea,
  severity: 'moderate' as PainSeverity,
  sensation: 'joint_discomfort' as PainSensation,
  actionTaken: 'stopped_exercise' as PainActionTaken,
});

function formatTimer(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function substitutesFor(ex: WorkoutExerciseLog): string[] {
  const found = props.catalog.find(
    (c) => (ex.exerciseId && c.id === ex.exerciseId) || c.name.toLowerCase() === ex.name.toLowerCase(),
  );
  return found?.substitutes ?? [];
}

function updateSet(exIdx: number, setIdx: number, patch: Partial<WorkoutSetLog>) {
  if (!props.draft) return;
  emit('update-draft', {
    exercises: props.draft.exercises.map((ex, i) =>
      i === exIdx
        ? { ...ex, sets: ex.sets.map((st, j) => (j === setIdx ? { ...st, ...patch } : st)) }
        : ex,
    ),
  });
}

function toggleSetDone(exIdx: number, setIdx: number, restSeconds: number) {
  const nextDone = !(props.draft?.exercises[exIdx]?.sets[setIdx]?.completed ?? false);
  updateSet(exIdx, setIdx, { completed: nextDone });
  if (nextDone) emit('start-rest', restSeconds);
}

function addSet(exIdx: number) {
  const ex = props.draft?.exercises[exIdx];
  if (!props.draft || !ex) return;
  const prev = ex.sets[ex.sets.length - 1];
  const nextSet: WorkoutSetLog = {
    setNumber: ex.sets.length + 1,
    reps: prev?.reps ?? 10,
    weightKg: prev?.weightKg ?? 0,
    rpe: null,
    rir: null,
    restSeconds: ex.restSeconds,
    completed: false,
    isWarmup: false,
    notes: '',
  };
  emit('update-draft', {
    exercises: props.draft.exercises.map((item, i) =>
      i === exIdx ? { ...item, sets: [...item.sets, nextSet] } : item,
    ),
  });
}

function removeExercise(exIdx: number) {
  if (!props.draft) return;
  emit('update-draft', { exercises: props.draft.exercises.filter((_, i) => i !== exIdx) });
}

function addPickedExercise() {
  const ex = props.catalog.find((c) => c.id === pickExerciseId.value);
  if (!ex) return;
  emit('add-exercise', ex);
  pickExerciseId.value = '';
}

function openPainForm(exIdx: number, ex: WorkoutExerciseLog) {
  painTargetIndex.value = exIdx;
  painForm.exerciseId = ex.exerciseId;
  painForm.exerciseName = ex.name;
}

function submitInlinePain() {
  emit('report-pain', {
    bodyArea: painForm.bodyArea,
    exerciseId: painForm.exerciseId,
    exerciseName: painForm.exerciseName,
    severity: painForm.severity,
    sensation: painForm.sensation,
    actionTaken: painForm.actionTaken,
  });
}

function applyPainSubstitute(subName: string) {
  if (painTargetIndex.value === null) return;
  emit('substitute-exercise', painTargetIndex.value, subName);
  painTargetIndex.value = null;
}
</script>
