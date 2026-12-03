<template>
  <!-- Modo foco: tela escura só com a tarefa e o relógio -->
  <div v-if="isFocusMode" class="focus-screen" role="dialog" aria-label="Modo foco">
    <p class="focus-kind">{{ kindLabel }}</p>
    <p class="focus-clock" aria-live="off">{{ display }}</p>
    <p v-if="activeTaskName" class="focus-task">{{ activeTaskName }}</p>
    <div class="focus-bar" aria-hidden="true">
      <span :style="{ width: `${Math.round(progress * 100)}%` }"></span>
    </div>
    <div class="focus-actions">
      <button v-if="isRunning" type="button" class="pw-btn" @click="pause">Pausar</button>
      <button v-else-if="isPaused" type="button" class="pw-btn" @click="resume">Retomar</button>
      <button v-if="!isIdle" type="button" class="pw-btn" @click="skip">
        {{ isBreak ? 'Pular pausa' : 'Parar' }}
      </button>
      <button type="button" class="pw-btn pw-btn--main" @click="exit">Sair do foco (Esc)</button>
    </div>
  </div>

  <div v-else class="pw-root">
    <button
      type="button"
      class="pw-toggle"
      :class="{ 'is-running': isRunning }"
      :aria-expanded="open"
      @click="open = !open"
    >
      ⏳ <span class="pw-time">{{ isIdle ? 'Foco' : display }}</span>
    </button>

    <div v-if="open" class="pw-panel" role="dialog" aria-label="Pomodoro">
      <!-- sem sessão: escolher a tarefa e começar -->
      <template v-if="isIdle">
        <label class="pw-field">
          <span>Tarefa</span>
          <select v-model="selectedTaskId" class="pw-input" aria-label="Tarefa">
            <option value="">Escolha uma missão…</option>
            <option v-for="task in candidates" :key="task._id" :value="task._id">{{ task.name }}</option>
          </select>
        </label>
        <div class="pw-actions">
          <button
            type="button"
            class="pw-btn pw-btn--main"
            :disabled="!selectedTaskId"
            @click="onStartFocus"
          >
            Iniciar foco ({{ config.focusSeconds / 60 }} min)
          </button>
          <button type="button" class="pw-btn" :disabled="!selectedTaskId" @click="onStartSprint">
            Começar em 2 minutos
          </button>
        </div>
      </template>

      <!-- com sessão -->
      <template v-else>
        <p class="pw-kind">{{ kindLabel }}</p>
        <p class="pw-clock">{{ display }}</p>
        <p v-if="activeTaskName" class="pw-task">{{ activeTaskName }}</p>
        <div class="pw-bar" aria-hidden="true">
          <span :style="{ width: `${Math.round(progress * 100)}%` }"></span>
        </div>
        <div class="pw-actions">
          <button v-if="isRunning" type="button" class="pw-btn" @click="pause">Pausar</button>
          <button v-else type="button" class="pw-btn" @click="resume">Retomar</button>
          <button type="button" class="pw-btn" @click="skip">
            {{ isBreak ? 'Pular pausa' : 'Parar' }}
          </button>
          <button v-if="!isBreak" type="button" class="pw-btn pw-btn--main" @click="enter">
            Modo foco
          </button>
        </div>

        <!-- trocar a tarefa no meio do foco: pede a razão -->
        <div v-if="canSwitch" class="pw-switch">
          <label class="pw-field">
            <span>Trocar de tarefa</span>
            <select v-model="switchTaskId" class="pw-input" aria-label="Nova tarefa">
              <option value="">Escolha outra missão…</option>
              <option v-for="task in switchCandidates" :key="task._id" :value="task._id">
                {{ task.name }}
              </option>
            </select>
          </label>
          <label v-if="switchTaskId" class="pw-field">
            <span>Por quê?</span>
            <select v-model="switchReason" class="pw-input" aria-label="Razão da troca">
              <option value="">Escolha a razão…</option>
              <option v-for="reason in SWITCH_REASON_OPTIONS" :key="reason.value" :value="reason.value">
                {{ reason.label }}
              </option>
            </select>
          </label>
          <button
            type="button"
            class="pw-btn"
            :disabled="!switchTaskId || !switchReason"
            @click="onSwitch"
          >
            Trocar
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useTaskStore } from '~/stores/task';
import { notify } from '~/composables/ui/useNotice';
import { usePomodoro } from '~/composables/usePomodoro';
import { handleFocusEscape, useFocusMode } from '~/composables/ui/useFocusMode';
import { getEffectiveStatus } from '~/features/tasks/composables/kanbanRules';
import type { SwitchReason } from '~/composables/utils/pomodoroMachine';

const SWITCH_REASON_OPTIONS: Array<{ value: SwitchReason; label: string }> = [
  { value: 'real-urgency', label: 'Urgência real' },
  { value: 'blocked', label: 'Fiquei bloqueado' },
  { value: 'energy-dropped', label: 'A energia caiu' },
  { value: 'external-interruption', label: 'Interrupção externa' },
];

const taskStore = useTaskStore();
const {
  state,
  config,
  display,
  progress,
  isIdle,
  isRunning,
  isPaused,
  isBreak,
  init,
  tick,
  startFocus,
  startSprint,
  pause,
  resume,
  skip,
  switchTask,
} = usePomodoro();
const { isFocusMode, enter, exit } = useFocusMode();

const open = ref(false);
const selectedTaskId = ref('');
const switchTaskId = ref('');
const switchReason = ref<SwitchReason | ''>('');

const openTasks = computed(() =>
  (taskStore.tasks as any[]).filter((t) => t?._id && !t.isConcluded && getEffectiveStatus(t) !== 'done'),
);
/** Em andamento primeiro: é nelas que se foca. */
const candidates = computed(() =>
  [...openTasks.value].sort(
    (a, b) => Number(getEffectiveStatus(b) === 'doing') - Number(getEffectiveStatus(a) === 'doing'),
  ),
);
const switchCandidates = computed(() => candidates.value.filter((t) => t._id !== state.value.taskId));

const activeTaskName = computed(
  () => (taskStore.tasks as any[]).find((t) => t._id === state.value.taskId)?.name ?? '',
);
const kindLabel = computed(
  () =>
    ({
      focus: 'Foco',
      'short-break': 'Pausa curta',
      'long-break': 'Pausa longa',
      sprint: 'Sprint de 2 minutos',
    })[state.value.kind],
);
const canSwitch = computed(() => state.value.kind === 'focus' && !isIdle.value);

function warnIfNotDoing(id: string) {
  const task = openTasks.value.find((t) => t._id === id);
  if (task && getEffectiveStatus(task) !== 'doing') {
    notify('Esta missão não está em "Em Andamento". Mova-a no mural para manter o quadro em dia.');
  }
}

function onStartFocus() {
  warnIfNotDoing(selectedTaskId.value);
  if (startFocus(selectedTaskId.value)) selectedTaskId.value = '';
}

function onStartSprint() {
  warnIfNotDoing(selectedTaskId.value);
  if (startSprint(selectedTaskId.value)) selectedTaskId.value = '';
}

async function onSwitch() {
  if (!switchTaskId.value || !switchReason.value) return;
  if (await switchTask(switchTaskId.value, switchReason.value)) {
    switchTaskId.value = '';
    switchReason.value = '';
  }
}

// Contagem regressiva no título da aba
let originalTitle = '';
watch([display, isIdle], ([clock, idle]) => {
  if (typeof document === 'undefined') return;
  if (idle) {
    if (originalTitle) document.title = originalTitle;
    originalTitle = '';
  } else {
    if (!originalTitle) originalTitle = document.title;
    document.title = `${clock} · ${originalTitle}`;
  }
});

// Sair do modo foco quando a sessão acaba
watch(isIdle, (idle) => {
  if (idle) exit();
});

const onVisible = () => {
  if (typeof document !== 'undefined' && !document.hidden) tick();
};

onMounted(() => {
  init();
  window.addEventListener('keydown', handleFocusEscape);
  document.addEventListener('visibilitychange', onVisible);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleFocusEscape);
  document.removeEventListener('visibilitychange', onVisible);
  if (originalTitle) document.title = originalTitle;
});
</script>

<style scoped>
.pw-root {
  position: fixed;
  left: 14px;
  bottom: 14px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.pw-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 38px;
  padding: 0 0.9rem;
  border-radius: 999px;
  border: 1.5px solid hsl(30, 45%, 40%);
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
  font-family: var(--font-guild-title, serif);
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.55);
}

.pw-toggle.is-running {
  border-color: hsl(42, 80%, 58%);
}

.pw-time {
  font-variant-numeric: tabular-nums;
}

.pw-panel {
  order: -1;
  width: min(320px, calc(100vw - 28px));
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem;
  border-radius: 12px;
  background: hsl(38, 45%, 92%);
  color: #3d2814;
  border: 2px solid hsl(30, 45%, 40%);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
}

.pw-kind,
.pw-task {
  margin: 0;
  font-size: 0.85rem;
  color: hsl(30, 30%, 38%);
}

.pw-clock {
  margin: 0;
  font-size: 2.4rem;
  font-family: var(--font-guild-title, serif);
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.pw-bar,
.focus-bar {
  height: 6px;
  border-radius: 999px;
  background: hsla(30, 45%, 40%, 0.25);
  overflow: hidden;
}

.pw-bar > span,
.focus-bar > span {
  display: block;
  height: 100%;
  background: hsl(42, 80%, 50%);
  transition: width 0.9s linear;
}

.pw-field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.78rem;
  font-weight: 600;
}

.pw-input {
  padding: 0.4rem 0.5rem;
  border-radius: 8px;
  border: 1px solid hsl(30, 40%, 60%);
  background: hsl(38, 60%, 96%);
  font-size: 0.9rem;
}

.pw-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.pw-btn {
  height: 36px;
  padding: 0 0.8rem;
  border-radius: 10px;
  border: 1px solid hsl(30, 45%, 40%);
  background: hsl(38, 50%, 85%);
  color: inherit;
  cursor: pointer;
}

.pw-btn--main {
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
}

.pw-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.pw-note {
  margin: 0;
  font-size: 0.8rem;
}

.pw-switch {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid hsl(30, 40%, 70%);
}

/* modo foco */
.focus-screen {
  position: fixed;
  inset: 0;
  z-index: 9000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem;
  background: rgba(10, 6, 4, 0.97);
  color: hsl(38, 65%, 86%);
}

.focus-kind {
  margin: 0;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  font-size: 0.9rem;
  opacity: 0.8;
}

.focus-clock {
  margin: 0;
  font-size: clamp(4rem, 18vw, 10rem);
  font-family: var(--font-guild-title, serif);
  font-variant-numeric: tabular-nums;
}

.focus-task {
  margin: 0;
  font-size: 1.3rem;
  text-align: center;
}

.focus-bar {
  width: min(480px, 80vw);
}

.focus-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
}
</style>
