<template>
  <div
    class="academy-study-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Modo de Estudo Minimalista"
  >
    <!-- a cena: a sala de estudo cobre a tela e o herói lê no tapete -->
    <div class="study-stage" aria-hidden="true">
      <span v-if="gameOn" class="study-hero" />
    </div>

    <div class="study-module" :class="{ 'has-select': track.modules.length > 1 }">
      <span class="study-kicker"
        >Módulo atual<span class="study-track"> · {{ track.title }}</span></span
      >
      <h2>{{ activeModule?.title ?? track.topic }}</h2>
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
      <form class="study-capture" @submit.prevent="captureIdea">
        <input
          v-model="idea"
          aria-label="Anotar uma ideia ou dúvida nas notas"
          placeholder="Uma ideia ou dúvida? Anote…"
          maxlength="600"
          :disabled="!notesReady"
        />
        <button type="submit" class="academy-btn" :disabled="!notesReady || !idea.trim()">Anotar</button>
      </form>
      <button
        v-if="activeModule && activeModule.status !== 'completed'"
        type="button"
        class="study-link"
        @click="$emit('complete-module', activeModule.id)"
      >
        ✓ Concluir módulo
      </button>
    </div>

    <div class="study-timer" role="group" aria-label="Cronômetro Pomodoro">
      <span class="study-kicker">Estudo</span>
      <div class="study-ring">
        <span class="study-kicker">{{ secondsLeft ? 'tempo restante' : 'tempo esgotado' }}</span>
        <b aria-live="off">{{ formatTimerClock(secondsLeft) }}</b>
      </div>
      <div class="study-presets">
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
    </div>

    <div class="study-messages">
      <p v-if="error" class="academy-alert" role="alert">{{ error }}</p>
      <p v-if="notice" class="academy-notice" role="status">{{ notice }}</p>
    </div>

    <nav class="study-bar" aria-label="Ações do estudo">
      <button type="button" class="academy-btn primary study-play" @click="toggleTimer">
        {{ running ? '⏸ Pausar' : '▶ Iniciar foco' }}
      </button>
      <button type="button" class="academy-btn" @click="resetTimer">↺ Reiniciar</button>
      <button
        v-for="item in PANELS"
        :key="item.id"
        type="button"
        class="academy-btn"
        :class="{
          'is-open': panel === item.id,
          'is-alert': item.id === 'help' && state?.diagnostics.blocked,
        }"
        :aria-expanded="panel === item.id"
        @click="togglePanel(item.id)"
      >
        {{ item.label }}
      </button>
      <button type="button" class="academy-btn study-exit" @click="closeMode">✕ Sair</button>
    </nav>

    <!-- os painéis ficam montados: o que foi digitado continua lá ao reabrir -->
    <aside v-show="panel" class="study-panel" aria-label="Painel do estudo">
      <header class="study-panel-head">
        <h3>{{ PANELS.find((item) => item.id === panel)?.title }}</h3>
        <button type="button" class="academy-btn ghost" @click="panel = null">✕ Fechar</button>
      </header>

      <div v-show="panel === 'material'">
        <AcademyStudyMaterial
          v-if="activeModule"
          :module="activeModule"
          :logged-minutes="state?.totalLoggedMinutes ?? 0"
          :average-rpe="state?.averageRpe ?? null"
        />
      </div>

      <section v-show="panel === 'notes'" aria-label="Notas rápidas">
        <button
          type="button"
          class="academy-btn"
          :disabled="savingNotes || !notesDirty"
          @click="flushNotes"
        >
          {{ savingNotes ? 'Salvando…' : notesReady && !notesDirty ? '✓ Salvas' : 'Salvar notas' }}
        </button>
        <textarea
          v-model="notesDraft"
          :disabled="!notesReady"
          class="academy-short-input academy-notes-area"
          rows="12"
          maxlength="8000"
          placeholder="Anote ideias, exemplos próprios ou dúvidas sem sair da leitura…"
        />
      </section>

      <div v-show="panel === 'help'">
        <AcademyCopingPanel
          :diagnostics="state?.diagnostics ?? null"
          :intervention="intervention"
          :loading="loadingCoping"
          @request="onRequestCoping"
          @start-timer="onStartCopingTimer"
          @dismiss="intervention = null"
        />
      </div>

      <form v-show="panel === 'session'" class="academy-session-form" @submit.prevent="onLogSession">
        <label class="academy-quiz-count">
          Minutos
          <input v-model.number="logMinutes" type="number" min="1" max="360" class="academy-num-input" />
        </label>
        <label class="academy-quiz-count">
          Esforço (RPE 1–10)
          <input v-model.number="rpe" type="number" min="1" max="10" class="academy-num-input" />
        </label>
        <label class="academy-check academy-web-toggle">
          <input v-model="stuckSignal" type="checkbox" />
          <span>Senti travamento ou fadiga nesta sessão</span>
        </label>
        <button type="submit" class="academy-btn primary" :disabled="loggingSession">
          {{ loggingSession ? 'Registrando…' : 'Registrar sessão de estudo' }}
        </button>
      </form>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { enterOwnFocusScreen, exitFocusMode } from '~/composables/ui/useFocusMode';
import type { StudyTrack } from '../academy.types';
import { useGameOn } from '~/composables/useGameSwitch';
import { formatTimerClock, type CopingKind, type CopingUsed } from '../academy-focus.types';
import { useAcademyFocus } from '../composables/useAcademyFocus';
import AcademyCopingPanel from './AcademyCopingPanel.vue';
import AcademyStudyMaterial from './AcademyStudyMaterial.vue';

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

type PanelId = 'material' | 'notes' | 'help' | 'session';
const PANELS: { id: PanelId; label: string; title: string }[] = [
  { id: 'material', label: '📖 Material', title: 'Leitura e roteiro do módulo' },
  { id: 'notes', label: '✎ Notas', title: 'Notas rápidas' },
  { id: 'help', label: '✦ Travei', title: 'Destravar' },
  { id: 'session', label: '✓ Registrar', title: 'Registrar sessão' },
];
const gameOn = useGameOn();
const panel = ref<PanelId | null>(null);
const idea = ref('');

function togglePanel(id: PanelId) {
  panel.value = panel.value === id ? null : id;
}

/** O que se anota na cena entra como uma linha a mais nas notas do módulo. */
function captureIdea() {
  const text = idea.value.trim();
  if (!text || !notesReady.value) return;
  notesDraft.value = [notesDraft.value.trimEnd(), `• ${text}`].filter(Boolean).join('\n').slice(0, 8000);
  idea.value = '';
  flushNotes();
}

const activeModuleId = ref(props.initialModuleId || props.track.modules[0]?.id || '');
const notesDraft = ref('');
const savedNotes = ref('');
// só depois de carregar dá para escrever: senão um texto velho ou vazio gravaria por cima
const notesReady = ref(false);
const notesDirty = computed(() => notesReady.value && notesDraft.value !== savedNotes.value);
const AUTOSAVE_MS = 1500;
let autosaveHandle: ReturnType<typeof setTimeout> | null = null;
let pendingSave: Promise<void> = Promise.resolve();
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
  notesReady.value = false;
  notesDraft.value = '';
  // quem volta logo a um módulo não pode ler antes de a gravação dele chegar
  await pendingSave;
  const loaded = await loadStudyState(props.track.id, moduleId);
  if (!loaded || moduleId !== activeModuleId.value) return;
  savedNotes.value = loaded.quickNotes ?? '';
  notesDraft.value = savedNotes.value;
  notesReady.value = true;
}

/** Grava o que ainda não foi gravado no módulo aberto. */
function flushNotes() {
  if (autosaveHandle) clearTimeout(autosaveHandle);
  autosaveHandle = null;
  if (!notesDirty.value) return;
  const moduleId = activeModuleId.value;
  const text = notesDraft.value;
  pendingSave = pendingSave.then(async () => {
    const saved = await saveQuickNotes(props.track.id, moduleId, text);
    if (saved && moduleId === activeModuleId.value) savedNotes.value = text;
  });
}

watch(notesDraft, () => {
  if (autosaveHandle) clearTimeout(autosaveHandle);
  autosaveHandle = notesDirty.value ? setTimeout(flushNotes, AUTOSAVE_MS) : null;
});

function switchModule(nextId: string) {
  flushNotes();
  activeModuleId.value = nextId;
  void hydrateModule(nextId);
}

async function onLogSession() {
  if (!activeModule.value) return;
  const mins = Math.max(1, Math.min(360, Math.round(Number(logMinutes.value) || timerMinutes.value)));
  const res = await logSession(props.track.id, activeModule.value.id, {
    durationMinutes: mins,
    pomodorosCompleted: mins >= 20 ? Math.max(1, Math.round(mins / 25)) : 0,
    rpe: Math.max(1, Math.min(10, Math.round(Number(rpe.value) || 5))),
    stuckSignal: stuckSignal.value,
    notes: notesReady.value ? notesDraft.value : undefined,
    copingUsed: copingUsed.value,
    startedAt: startedAtIso ?? undefined,
    endedAt: new Date().toISOString(),
  });
  if (res) {
    savedNotes.value = notesDraft.value;
    stuckSignal.value = false;
    copingUsed.value = 'none';
    startedAtIso = null;
    panel.value = null;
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
  panel.value = null;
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
    // Esc fecha primeiro o que está por cima
    if (panel.value) panel.value = null;
    else closeMode();
  }
}

watch(
  () => props.initialModuleId,
  (next) => {
    if (next && next !== activeModuleId.value) switchModule(next);
  },
);

onMounted(() => {
  enterOwnFocusScreen();
  window.addEventListener('keydown', onKeydown);
  void hydrateModule(activeModuleId.value);
});

onBeforeUnmount(() => {
  flushNotes();
  stopTick();
  window.removeEventListener('keydown', onKeydown);
  exitFocusMode();
});
</script>

<style src="./AcademyStudyScene.css"></style>
