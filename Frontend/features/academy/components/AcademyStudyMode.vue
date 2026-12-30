<template>
  <div
    class="academy-study-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Modo de Estudo Minimalista"
  >
    <header class="academy-study-topbar">
      <div class="academy-study-title">
        <span class="academy-eyebrow">Modo de Estudo Minimalista · {{ track.title }}</span>
        <h2>{{ activeModule?.title ?? track.topic }}</h2>
      </div>

      <div class="academy-inline-row">
        <select
          v-if="track.modules.length > 1"
          class="academy-status-select"
          aria-label="Trocar módulo em estudo"
          :value="activeModuleId"
          @change="switchModule(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="(mod, idx) in track.modules" :key="mod.id" :value="mod.id">
            {{ idx + 1 }}. {{ mod.title }}
          </option>
        </select>

        <button
          v-if="activeModule && activeModule.status !== 'completed'"
          type="button"
          class="academy-btn"
          @click="$emit('complete-module', activeModule.id)"
        >
          ✓ Concluir módulo
        </button>

        <button type="button" class="academy-btn ghost" @click="closeMode">✕ Sair do modo foco</button>
      </div>
    </header>

    <p v-if="error" class="academy-alert" role="alert">{{ error }}</p>
    <p v-if="notice" class="academy-notice" role="status">{{ notice }}</p>

    <div v-if="activeModule" class="academy-study-grid">
      <section class="academy-focus-card academy-reading-pane" aria-label="Material de estudo">
        <div class="academy-section-head">
          <div>
            <h3>Leitura e roteiro do módulo</h3>
            <p class="academy-section-sub">
              Estimado: {{ formatStudyDuration(activeModule.estimatedMinutes) }} · Acumulado:
              <strong>{{ formatStudyDuration(state?.totalLoggedMinutes ?? 0) }}</strong>
              <template v-if="state?.averageRpe"> · RPE médio: {{ state.averageRpe }}/10</template>
            </p>
          </div>
          <div v-if="activeModule.summaries.length > 1" class="academy-inline-row">
            <button
              v-for="item in activeModule.summaries"
              :key="item.id"
              type="button"
              class="academy-chip"
              :class="{ 'is-active': selectedDepth === item.depth }"
              @click="selectedDepth = item.depth"
            >
              {{ SUMMARY_DEPTH_LABELS[item.depth] }}
            </button>
          </div>
        </div>

        <p v-if="activeModule.summary" class="academy-reading-lead">{{ activeModule.summary }}</p>

        <article v-if="activeSummary" class="academy-reading-summary">
          <div class="academy-summary-body">{{ activeSummary.summary }}</div>
          <blockquote v-if="activeSummary.analogy" class="academy-analogy-box">
            <strong>Analogia</strong>
            <p>{{ activeSummary.analogy }}</p>
          </blockquote>
          <ul v-if="activeSummary.keyPoints.length" class="academy-objectives">
            <li v-for="kp in activeSummary.keyPoints" :key="kp">{{ kp }}</li>
          </ul>
          <p v-if="activeSummary.checkQuestion" class="academy-check-question">
            <strong>Active Recall:</strong> {{ activeSummary.checkQuestion }}
          </p>
        </article>
        <p v-else class="academy-empty-inline">
          Sem resumo gerado para este módulo ainda. Você pode estudar pelos objetivos e links abaixo ou
          gerar um resumo na aba <strong>Resumos e Analogias</strong>.
        </p>

        <div v-if="activeModule.objectives.length" class="academy-reading-block">
          <h4>Objetivos desta etapa</h4>
          <ul class="academy-objectives">
            <li v-for="obj in activeModule.objectives" :key="obj">{{ obj }}</li>
          </ul>
        </div>

        <div v-if="activeModule.resources.length" class="academy-reading-block">
          <h4>Materiais curados</h4>
          <ul class="academy-source-links">
            <li v-for="res in activeModule.resources" :key="res.id">
              <a :href="res.url" target="_blank" rel="noopener noreferrer">{{ res.title }} ↗</a>
            </li>
          </ul>
        </div>
      </section>

      <div class="academy-study-side">
        <section class="academy-focus-card academy-pomodoro-card" aria-label="Cronômetro Pomodoro">
          <div class="academy-pomodoro-presets" role="group" aria-label="Duração do cronômetro">
            <button
              v-for="preset in PRESETS"
              :key="preset.minutes"
              type="button"
              class="academy-chip"
              :class="{ 'is-active': timerMinutes === preset.minutes }"
              @click="selectPreset(preset.minutes)"
            >
              {{ preset.label }}
            </button>
          </div>

          <div class="academy-pomodoro-clock" aria-live="off">
            {{ formatTimerClock(secondsLeft) }}
          </div>

          <div class="academy-pomodoro-controls">
            <button type="button" class="academy-btn primary" @click="toggleTimer">
              {{ running ? '⏸ Pausar' : '▶ Iniciar foco' }}
            </button>
            <button type="button" class="academy-btn" @click="resetTimer">↺ Reiniciar</button>
          </div>

          <form class="academy-session-form" @submit.prevent="onLogSession">
            <div class="academy-inline-row">
              <label class="academy-quiz-count">
                Minutos
                <input
                  v-model.number="logMinutes"
                  type="number"
                  min="1"
                  max="360"
                  class="academy-num-input"
                />
              </label>
              <label class="academy-quiz-count">
                Esforço (RPE 1–10)
                <input v-model.number="rpe" type="number" min="1" max="10" class="academy-num-input" />
              </label>
            </div>
            <label class="academy-check academy-web-toggle">
              <input v-model="stuckSignal" type="checkbox" />
              <span>Senti travamento ou fadiga nesta sessão</span>
            </label>
            <button type="submit" class="academy-btn primary" :disabled="loggingSession">
              {{ loggingSession ? 'Registrando…' : 'Registrar sessão de estudo' }}
            </button>
          </form>
        </section>

        <section class="academy-focus-card" aria-label="Notas rápidas">
          <div class="academy-section-head">
            <h3>Notas rápidas</h3>
            <button type="button" class="academy-btn" :disabled="savingNotes" @click="onSaveNotes">
              {{ savingNotes ? 'Salvando…' : 'Salvar notas' }}
            </button>
          </div>
          <textarea
            v-model="notesDraft"
            class="academy-short-input academy-notes-area"
            rows="6"
            maxlength="8000"
            placeholder="Anote ideias, exemplos próprios ou dúvidas sem sair da leitura…"
          />
        </section>

        <AcademyCopingPanel
          :diagnostics="state?.diagnostics ?? null"
          :intervention="intervention"
          :loading="loadingCoping"
          @request="onRequestCoping"
          @start-timer="onStartCopingTimer"
          @dismiss="intervention = null"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { enterFocusMode, exitFocusMode } from '~/composables/ui/useFocusMode';
import {
  SUMMARY_DEPTH_LABELS,
  formatStudyDuration,
  type StudySummaryDepth,
  type StudyTrack,
} from '../academy.types';
import { formatTimerClock, type CopingKind, type CopingUsed } from '../academy-focus.types';
import { useAcademyFocus } from '../composables/useAcademyFocus';
import AcademyCopingPanel from './AcademyCopingPanel.vue';

const PRESETS = [
  { minutes: 25, label: '25 min' },
  { minutes: 15, label: '15 min' },
  { minutes: 5, label: 'Pausa 5m' },
  { minutes: 2, label: 'Micro 2m' },
];

const props = defineProps<{
  track: StudyTrack;
  initialModuleId: string;
}>();

const emit = defineEmits<{
  close: [];
  'complete-module': [moduleId: string];
  'session-logged': [];
}>();

const {
  state,
  intervention,
  savingNotes,
  loggingSession,
  loadingCoping,
  notice,
  error,
  loadStudyState,
  saveQuickNotes,
  logSession,
  requestCoping,
} = useAcademyFocus();

const activeModuleId = ref(props.initialModuleId || props.track.modules[0]?.id || '');
const selectedDepth = ref<StudySummaryDepth>('practical');
const notesDraft = ref('');
const timerMinutes = ref(25);
const secondsLeft = ref(25 * 60);
const running = ref(false);
const logMinutes = ref(25);
const rpe = ref(5);
const stuckSignal = ref(false);
const copingUsed = ref<CopingUsed>('none');
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let startedAtIso: string | null = null;

const activeModule = computed(
  () =>
    props.track.modules.find((mod) => mod.id === activeModuleId.value) ?? props.track.modules[0] ?? null,
);

const activeSummary = computed(() => {
  const list = activeModule.value?.summaries ?? [];
  return list.find((s) => s.depth === selectedDepth.value) ?? list[0] ?? null;
});

function stopTick() {
  running.value = false;
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}

function selectPreset(minutes: number) {
  stopTick();
  timerMinutes.value = minutes;
  secondsLeft.value = minutes * 60;
  logMinutes.value = minutes;
}

function toggleTimer() {
  if (running.value) {
    stopTick();
    return;
  }
  if (!startedAtIso) startedAtIso = new Date().toISOString();
  running.value = true;
  intervalHandle = setInterval(() => {
    if (secondsLeft.value > 0) {
      secondsLeft.value -= 1;
    } else {
      stopTick();
    }
  }, 1000);
}

function resetTimer() {
  stopTick();
  secondsLeft.value = timerMinutes.value * 60;
  startedAtIso = null;
}

async function hydrateModule(moduleId: string) {
  if (!moduleId) return;
  intervention.value = null;
  const loaded = await loadStudyState(props.track.id, moduleId);
  notesDraft.value = loaded?.quickNotes ?? activeModule.value?.quickNotes ?? '';
}

function switchModule(nextId: string) {
  activeModuleId.value = nextId;
  void hydrateModule(nextId);
}

async function onSaveNotes() {
  if (!activeModule.value) return;
  await saveQuickNotes(props.track.id, activeModule.value.id, notesDraft.value);
}

async function onLogSession() {
  if (!activeModule.value) return;
  const mins = Math.max(1, Math.min(360, Math.round(Number(logMinutes.value) || timerMinutes.value)));
  const res = await logSession(props.track.id, activeModule.value.id, {
    durationMinutes: mins,
    pomodorosCompleted: mins >= 20 ? Math.max(1, Math.round(mins / 25)) : 0,
    rpe: Math.max(1, Math.min(10, Math.round(Number(rpe.value) || 5))),
    stuckSignal: stuckSignal.value,
    notes: notesDraft.value,
    copingUsed: copingUsed.value,
    startedAt: startedAtIso ?? undefined,
    endedAt: new Date().toISOString(),
  });
  if (res) {
    stuckSignal.value = false;
    copingUsed.value = 'none';
    startedAtIso = null;
    emit('session-logged');
  }
}

async function onRequestCoping(kind: CopingKind, symptom: string) {
  if (!activeModule.value) return;
  copingUsed.value = kind;
  await requestCoping(props.track.id, activeModule.value.id, {
    kind,
    symptom: symptom || undefined,
    currentRpe: rpe.value,
  });
}

function onStartCopingTimer(minutes: number, kind: CopingKind) {
  copingUsed.value = kind;
  selectPreset(minutes);
  toggleTimer();
}

function closeMode() {
  stopTick();
  exitFocusMode();
  emit('close');
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeMode();
  }
}

watch(
  () => props.initialModuleId,
  (next) => {
    if (next && next !== activeModuleId.value) switchModule(next);
  },
);

onMounted(() => {
  enterFocusMode();
  window.addEventListener('keydown', onKeydown);
  void hydrateModule(activeModuleId.value);
});

onBeforeUnmount(() => {
  stopTick();
  window.removeEventListener('keydown', onKeydown);
  exitFocusMode();
});
</script>
