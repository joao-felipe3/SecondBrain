<template>
  <section class="kitchen-panel" aria-label="Microciclo semanal de treino">
    <div class="kitchen-toolbar">
      <div class="week-nav">
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          @click="emit('step-week', -1)"
        >
          ← Anterior
        </button>
        <div class="week-nav-label">
          <strong>
            Semana de {{ formatShortDate(micro.weekStart) }} a {{ formatShortDate(micro.weekEnd) }}
          </strong>
          <span>
            {{ INTENSITY_LABELS[micro.weekIntensity] }}
            <template v-if="micro.cycleContext">
              · {{ micro.cycleContext.mesocycleTitle }} ({{ micro.cycleContext.week.volumePercent }}%
              volume · RPE {{ micro.cycleContext.week.targetRpe }})
            </template>
          </span>
        </div>
        <button
          type="button"
          class="kitchen-btn is-ghost"
          :disabled="busy"
          @click="emit('step-week', 1)"
        >
          Próxima →
        </button>
      </div>

      <button type="button" class="kitchen-btn is-primary" @click="showForm = !showForm">
        {{ showForm ? 'Fechar' : '+ Nova sessão' }}
      </button>
    </div>

    <div v-if="recoveryAlert" class="expiring-recipes-box" role="status" data-recovery-alert="true">
      <h3>🛡️ Aviso de recuperação (sem bloqueio nem culpa)</h3>
      <p>{{ recoveryAlert.warning }}</p>
      <div v-if="recoveryAlert.suggestedAlternativeDate" class="editor-footer">
        <button
          type="button"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="accept-recovery-suggestion"
          @click="
            emit('reschedule-session', recoveryAlert.sessionId, recoveryAlert.suggestedAlternativeDate)
          "
        >
          Mover para {{ formatShortDate(recoveryAlert.suggestedAlternativeDate) }} (respeita 48h)
        </button>
      </div>
    </div>

    <form v-if="showForm" class="recipe-form" @submit.prevent="submitSession">
      <h3>Agendar sessão no microciclo</h3>
      <div class="editor-grid">
        <label>
          <span>Nome da sessão *</span>
          <input
            v-model="form.title"
            type="text"
            class="kitchen-input"
            required
            maxlength="120"
            placeholder="Ex.: Treino A — Superiores"
          />
        </label>
        <label>
          <span>Data *</span>
          <input v-model="form.date" type="date" class="kitchen-input" required />
        </label>
        <label>
          <span>Tipo</span>
          <select v-model="form.kind" class="kitchen-select">
            <option v-for="(label, key) in SESSION_KIND_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
        <label>
          <span>Duração (min)</span>
          <input
            v-model.number="form.durationMinutes"
            type="number"
            min="10"
            max="240"
            class="kitchen-input"
          />
        </label>
      </div>

      <div class="training-days-block">
        <span>Grupos musculares trabalhados (usados para proteger 48h de descanso)</span>
        <div class="training-days-pills">
          <button
            v-for="(label, key) in MUSCLE_LABELS"
            :key="key"
            type="button"
            class="filter-pill"
            :class="{ 'is-active': form.muscleGroups.includes(key) }"
            @click="toggleMuscle(key)"
          >
            {{ label }}
          </button>
        </div>
      </div>

      <div v-if="exercises.length > 0" class="training-days-block">
        <span>Adicionar exercício do catálogo (opcional)</span>
        <div class="template-save-form">
          <select v-model="selectedExerciseId" class="kitchen-select">
            <option value="">Escolher exercício...</option>
            <option v-for="ex in exercises" :key="ex.id" :value="ex.id">
              {{ ex.name }} ({{ MUSCLE_LABELS[ex.muscleGroup] }})
            </option>
          </select>
          <button
            type="button"
            class="kitchen-btn is-secondary is-sm"
            :disabled="!selectedExerciseId"
            @click="appendSelectedExercise"
          >
            + Incluir
          </button>
        </div>
        <ul v-if="form.plannedExercises.length > 0" class="template-list">
          <li v-for="(ex, i) in form.plannedExercises" :key="i" class="template-item">
            <span>{{ ex.name }} · {{ ex.targetSets }}x{{ ex.targetReps }}</span>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              @click="form.plannedExercises.splice(i, 1)"
            >
              ✕
            </button>
          </li>
        </ul>
      </div>

      <div class="editor-footer">
        <button type="submit" class="kitchen-btn is-primary" :disabled="busy || !form.title.trim()">
          Encaixar na rotina
        </button>
      </div>
    </form>

    <div v-if="micro.sessions.length > 0" class="recipes-grid">
      <article
        v-for="session in micro.sessions"
        :key="session.id"
        class="recipe-card"
        :data-session-id="session.id"
      >
        <header class="recipe-card-head">
          <div>
            <div class="slot-time-title">
              <span class="slot-time">
                {{ WEEKDAY_NAMES[session.dayOfWeek] }} {{ formatShortDate(session.date) }} ·
                {{ formatMinuteOfDay(session.plannedMinute) }}
              </span>
              <strong>{{ session.title }}</strong>
            </div>
            <p class="kitchen-muted">
              {{ SESSION_KIND_LABELS[session.kind] }} · ⏱️ {{ session.durationMinutes }} min ·
              {{ INTENSITY_LABELS[session.intensity] }}
            </p>
          </div>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            aria-label="Remover sessão"
            :disabled="busy"
            @click="emit('delete-session', session.id)"
          >
            🗑️
          </button>
        </header>

        <p v-if="session.routineHint" class="slot-routine-hint">Rotina: {{ session.routineHint }}</p>

        <div v-if="session.muscleGroups.length > 0" class="slot-context-row">
          <span v-for="m in session.muscleGroups" :key="m" class="context-chip">
            {{ MUSCLE_LABELS[m] }}
          </span>
          <span
            v-if="session.routineCommitmentId"
            class="wing-pill is-open"
            data-session-reserved="true"
          >
            ✅ Na Rotina
          </span>
        </div>

        <p v-if="session.recoveryWarning" class="slot-warnings">⚠️ {{ session.recoveryWarning }}</p>

        <ul v-if="session.plannedExercises.length > 0" class="training-ex-preview">
          <li v-for="(ex, idx) in session.plannedExercises" :key="idx">
            {{ ex.name }} — {{ ex.targetSets }}x{{ ex.targetReps }}
          </li>
        </ul>

        <div class="slot-quick-actions">
          <button
            type="button"
            class="kitchen-btn is-primary is-xs"
            :disabled="busy"
            :data-start-session="session.id"
            @click="emit('start-session', session)"
          >
            ▶ Iniciar sessão
          </button>

          <select
            :value="session.status"
            class="kitchen-select is-xs"
            :aria-label="`Status de ${session.title}`"
            :disabled="busy"
            @change="onStatusChange(session.id, $event)"
          >
            <option v-for="(label, key) in SESSION_STATUS_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>

          <button
            type="button"
            class="kitchen-btn is-secondary is-xs"
            :disabled="busy"
            :data-reserve-session="session.id"
            @click="emit('reserve-session', session.id)"
          >
            📅 {{ session.routineCommitmentId ? 'Atualizar na Rotina' : 'Reservar na Rotina' }}
          </button>

          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            :data-open-reschedule="session.id"
            @click="openReschedule(session)"
          >
            🔄 Remarcar
          </button>
        </div>

        <form
          v-if="reschedulingId === session.id"
          class="template-save-form"
          @submit.prevent="confirmReschedule(session.id)"
        >
          <input
            v-model="rescheduleDate"
            type="date"
            class="kitchen-input"
            aria-label="Nova data da sessão"
            required
          />
          <button type="submit" class="kitchen-btn is-primary is-sm" :disabled="busy || !rescheduleDate">
            Confirmar nova data
          </button>
        </form>
      </article>
    </div>

    <div v-else class="kitchen-empty">
      <p>
        Nenhuma sessão agendada nesta semana. Crie suas sessões acima — o app encontra a janela livre na
        sua Rotina Invisível e protege seu descanso ao remarcar.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { formatMinuteOfDay, formatShortDate, WEEKDAY_NAMES } from '~/features/home/kitchen.types';
import {
  INTENSITY_LABELS,
  MUSCLE_LABELS,
  SESSION_KIND_LABELS,
  SESSION_STATUS_LABELS,
  type ExerciseItem,
  type MicrocycleSession,
  type MicrocycleWeek,
  type MuscleGroup,
  type PlannedExercise,
  type TrainingSessionKind,
  type TrainingSessionStatus,
} from '../training.types';

const props = defineProps<{
  micro: MicrocycleWeek;
  exercises: ExerciseItem[];
  recoveryAlert: { sessionId: string; warning: string; suggestedAlternativeDate: string | null } | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  'step-week': [delta: number];
  'add-session': [payload: Record<string, unknown>];
  'update-session': [sessionId: string, payload: Record<string, unknown>];
  'reschedule-session': [sessionId: string, targetDate: string];
  'reserve-session': [sessionId: string];
  'delete-session': [sessionId: string];
  'start-session': [session: MicrocycleSession];
}>();

const showForm = ref(false);
const selectedExerciseId = ref('');
const reschedulingId = ref<string | null>(null);
const rescheduleDate = ref('');

const form = reactive({
  title: '',
  date: '',
  kind: 'hypertrophy' as TrainingSessionKind,
  durationMinutes: 60,
  muscleGroups: [] as MuscleGroup[],
  plannedExercises: [] as PlannedExercise[],
});

watch(
  () => props.micro.weekStart,
  (ws) => {
    form.date = ws;
  },
  { immediate: true },
);

function toggleMuscle(m: MuscleGroup) {
  if (form.muscleGroups.includes(m)) {
    form.muscleGroups = form.muscleGroups.filter((item) => item !== m);
  } else {
    form.muscleGroups = [...form.muscleGroups, m];
  }
}

function appendSelectedExercise() {
  const ex = props.exercises.find((e) => e.id === selectedExerciseId.value);
  if (!ex) return;
  form.plannedExercises.push({
    exerciseId: ex.id,
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    targetSets: 3,
    targetReps: ex.isCardio ? '30 min' : '8-12',
    targetRpe: 7.5,
    restSeconds: 90,
    notes: '',
  });
  if (!form.muscleGroups.includes(ex.muscleGroup)) {
    form.muscleGroups.push(ex.muscleGroup);
  }
  selectedExerciseId.value = '';
}

function submitSession() {
  if (!form.title.trim() || !form.date) return;
  emit('add-session', {
    title: form.title.trim(),
    date: form.date,
    kind: form.kind,
    durationMinutes: form.durationMinutes,
    muscleGroups: form.muscleGroups,
    plannedExercises: form.plannedExercises,
  });
  form.title = '';
  form.muscleGroups = [];
  form.plannedExercises = [];
  showForm.value = false;
}

function onStatusChange(sessionId: string, event: Event) {
  emit('update-session', sessionId, {
    status: (event.target as HTMLSelectElement).value as TrainingSessionStatus,
  });
}

function openReschedule(session: MicrocycleSession) {
  if (reschedulingId.value === session.id) {
    reschedulingId.value = null;
    return;
  }
  reschedulingId.value = session.id;
  rescheduleDate.value = session.date;
}

function confirmReschedule(sessionId: string) {
  if (!rescheduleDate.value) return;
  emit('reschedule-session', sessionId, rescheduleDate.value);
  reschedulingId.value = null;
}
</script>
