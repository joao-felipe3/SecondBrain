<template>
  <!-- Modo foco: tela só com o relógio e a missão, num salão à luz de vela -->
  <div v-if="isFocusMode" class="focus-screen" role="dialog" aria-label="Modo foco">
    <p class="focus-kind">{{ kindLabel }}</p>

    <div class="focus-ring">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle class="ring-track" cx="100" cy="100" r="92" />
        <circle
          class="ring-progress"
          cx="100"
          cy="100"
          r="92"
          :stroke-dasharray="RING_LENGTH"
          :stroke-dashoffset="RING_LENGTH * (1 - progress)"
        />
      </svg>
      <p class="focus-clock" aria-live="off">{{ display }}</p>
    </div>

    <div v-if="activeTask" class="focus-quest">
      <p class="focus-task">{{ activeTask.name }}</p>
      <p v-if="activeTask.description" class="focus-desc">{{ activeTask.description }}</p>
    </div>

    <CombatStage v-if="!isBreak" />

    <!-- fim de um foco completo (item 2, P-02): a pausa começa e é a hora natural de marcar como está o dia -->
    <CheckInPicker
      v-if="showBreakCheckIn"
      compact
      class="focus-check-in"
      title="Foco completo. Como está o seu dia?"
      @checked="breakCheckedIn = true"
    />

    <div class="focus-bar" aria-hidden="true">
      <span :style="{ width: `${Math.round(progress * 100)}%` }"></span>
    </div>

    <!-- checklist na lateral: dá para marcar os passos sem sair do foco -->
    <aside v-if="steps.length" class="focus-checklist" aria-label="Checklist">
      <h3>
        Passos
        <span class="focus-checklist-count">{{ doneSteps }}/{{ steps.length }}</span>
      </h3>
      <ul>
        <li v-for="step in steps" :key="step.index" :class="{ 'is-done': step.completed }">
          <label>
            <input
              type="checkbox"
              :checked="step.completed"
              :aria-label="step.text"
              @change="toggleStep(step)"
            />
            <span>{{ step.text }}</span>
          </label>
        </li>
      </ul>
    </aside>

    <!-- todos os passos marcados: oferece concluir a missão e encerrar o foco com o tempo real -->
    <div v-if="allStepsDone" class="focus-finish" role="status">
      <p>Todos os passos feitos.</p>
      <button type="button" class="pw-btn pw-btn--main" @click="onFinishTask">Concluir missão</button>
    </div>

    <div class="focus-actions">
      <MakerInterruptButton
        v-if="state.kind === 'maker'"
        :cooldown-minutes="maker.cooldownSuggestionMinutes.value"
        @interrupt="(reason, note) => maker.logInterruption(reason, note)"
        @dismiss="maker.dismissCooldownSuggestion()"
        @stop="maker.stopForCooldown()"
      />
      <button v-if="canFinishEarly && !allStepsDone" type="button" class="pw-btn" @click="onFinishTask">
        Terminei
      </button>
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
        <label v-if="selectedTaskId" class="pw-field">
          <span>Primeiro passo do sprint (2 min)</span>
          <input
            v-model="sprintStep"
            class="pw-input"
            type="text"
            maxlength="80"
            aria-label="Primeiro passo do sprint"
            @keydown.enter.prevent="onStartSprint"
          />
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
        <div class="pw-maker-row">
          <button type="button" class="pw-btn" :disabled="!selectedTaskId" @click="onOpenMaker">
            Bloco Maker (60–120 min)
          </button>
        </div>
      </template>

      <!-- com sessão -->
      <template v-else>
        <p class="pw-kind">{{ kindLabel }}</p>
        <p class="pw-mode-badge" :class="`is-${workMode}`">
          {{ workMode === 'maker' ? 'Bloco Maker · Deep Work' : 'Modo Manager' }}
        </p>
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
          <p v-if="state.kind === 'maker'" class="pw-maker-warn">
            Trocar de tarefa encerra o Bloco Maker atual.
          </p>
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

      <!-- check-in do jogo (item 2): marcar como está o dia sem sair do pomodoro -->
      <CheckInPicker compact class="pw-check-in" />
    </div>
  </div>
  <MakerBlockDialog
    v-model:duration="maker.durationMin.value"
    v-model:intention="maker.intention.value"
    v-model:first-touch="maker.firstTouch.value"
    :phase="maker.phase.value"
    :kit="maker.kitItems.value"
    :warmup-remaining="maker.warmupRemaining.value"
    @next="maker.beginWarmup()"
    @launch="onLaunchMaker"
    @cancel="maker.cancelSetup()"
  />
  <MakerCooldownDialog
    :open="maker.phase.value === 'cooldown'"
    :remaining="maker.cooldownRemaining.value"
    @submit="maker.finishCooldown($event)"
  />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useTaskStore } from '~/stores/task';
import { notify } from '~/composables/ui/useNotice';
import { usePomodoro } from '~/composables/usePomodoro';
import { useCombatSocket } from '~/composables/useCombatSocket';
import CombatStage from '~/features/hero/components/CombatStage.vue';
import CheckInPicker from '~/features/pomodoro/components/CheckInPicker.vue';
import MakerBlockDialog from '~/features/pomodoro/components/MakerBlockDialog.vue';
import MakerCooldownDialog from '~/features/pomodoro/components/MakerCooldownDialog.vue';
import MakerInterruptButton from '~/features/pomodoro/components/MakerInterruptButton.vue';
import { useMakerBlock } from '~/features/pomodoro/composables/useMakerBlock';
import { sessionMode } from '~/features/pomodoro/makerMode';
import { useCharacter } from '~/composables/useCharacter';
import { handleFocusEscape, useFocusMode } from '~/composables/ui/useFocusMode';
import { getEffectiveStatus } from '~/features/tasks/composables/kanbanRules';
import { checklistWithSprintStep, suggestedSprintStep } from '~/features/tasks/composables/sprintStep';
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
  finishEarly,
  switchTask,
} = usePomodoro();
const { isFocusMode, enter, exit } = useFocusMode();
const { snapshot: character } = useCharacter();
const maker = useMakerBlock();

/** já marcou o check-in nesta pausa (some até o próximo foco) */
const breakCheckedIn = ref(false);
/**
 * Na pausa depois de um foco completo, a tela de foco pergunta como está o dia, se dá para marcar agora (o limite é
 * de um check-in por hora) e com o jogo ligado.
 */
const showBreakCheckIn = computed(
  () =>
    isBreak.value &&
    !isIdle.value &&
    !breakCheckedIn.value &&
    !!character.value &&
    character.value.status !== 'disabled' &&
    (character.value.mood?.nextInMinutes ?? 0) <= 0,
);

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

const RING_LENGTH = 2 * Math.PI * 92;
const activeTask = computed<any>(
  () => (taskStore.tasks as any[]).find((t) => t._id === state.value.taskId) ?? null,
);
/** Todos os passos do checklist da missão, com o índice da API (os antigos são só texto). */
const steps = computed(() => {
  const list = activeTask.value?.checklist;
  if (!Array.isArray(list)) return [];
  return list
    .map((item: any, index: number) => ({
      index,
      text: String(typeof item === 'string' ? item : (item?.item ?? '')),
      completed: typeof item === 'string' ? false : !!item?.completed,
    }))
    .filter((step) => step.text);
});
const doneSteps = computed(() => steps.value.filter((step) => step.completed).length);
const canFinishEarly = computed(() => !isIdle.value && !isBreak.value && !!state.value.taskId);
const allStepsDone = computed(
  () => canFinishEarly.value && steps.value.length > 0 && doneSteps.value === steps.value.length,
);

/** A missão ficou pronta: encerra o foco (completo, com o tempo real) e conclui a tarefa. */
async function onFinishTask() {
  const id = state.value.taskId;
  if (!id) return;
  await finishEarly();
  await taskStore.concludeTask(id);
}

async function toggleStep(step: { index: number; completed: boolean }) {
  const task = activeTask.value;
  const id = task?._id;
  if (!id || !Array.isArray(task.checklist)) return;
  if (typeof task.checklist[step.index] === 'string') {
    // passo antigo, só texto: o servidor espera objetos, então grava a lista inteira convertida
    const full = task.checklist.map((item: any, index: number) => {
      const asObject = typeof item === 'string' ? { item, completed: false } : { ...item };
      return index === step.index ? { ...asObject, completed: true } : asObject;
    });
    await taskStore.updateMicroTaskChecklistFull(id, full);
    void useCombatSocket()
      .triggerChecklistCriticalStrike(id, String(step.index))
      .catch(() => undefined);
    return;
  }
  const nextDone = !step.completed;
  await taskStore.updateMicroTaskChecklistItem(id, step.index, nextDone);
  if (nextDone) {
    void useCombatSocket()
      .triggerChecklistCriticalStrike(id, String(step.index))
      .catch(() => undefined);
  }
}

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
      maker: 'Bloco Maker',
    })[state.value.kind],
);
const workMode = computed(() => sessionMode(state.value.kind));
const canSwitch = computed(
  () => (state.value.kind === 'focus' || state.value.kind === 'maker') && !isIdle.value,
);

function warnIfNotDoing(id: string) {
  const task = openTasks.value.find((t) => t._id === id);
  if (task && getEffectiveStatus(task) !== 'doing') {
    notify('Esta missão não está em "Em Andamento". Mova-a no mural para manter o quadro em dia.');
  }
}

function onStartFocus() {
  warnIfNotDoing(selectedTaskId.value);
  // começar o foco abre a tela de foco, como o play do cartão
  if (startFocus(selectedTaskId.value)) {
    selectedTaskId.value = '';
    open.value = false;
    enter();
  }
}

function onOpenMaker() {
  const id = selectedTaskId.value;
  if (!id) return;
  const task = openTasks.value.find((t) => t._id === id);
  maker.openForTask(id, Array.isArray(task?.kit) ? task.kit : []);
}

function onLaunchMaker() {
  warnIfNotDoing(maker.taskId.value);
  if (maker.launchMaker()) {
    selectedTaskId.value = '';
    open.value = false;
    enter();
  }
}

/** O passo do sprint vem do primeiro pendente do checklist da missão escolhida, ou do texto padrão; dá para editar. */
const sprintStep = ref('');
watch(selectedTaskId, (id) => {
  const task = openTasks.value.find((t) => t._id === id);
  sprintStep.value = id ? suggestedSprintStep(task?.checklist) : '';
});

async function onStartSprint() {
  const id = selectedTaskId.value;
  if (!id) return;
  const task = openTasks.value.find((t) => t._id === id);
  // o passo do sprint entra no checklist (se ainda não for um dos pendentes) antes de começar
  const checklist = checklistWithSprintStep(task?.checklist, sprintStep.value);
  if (checklist) await taskStore.updateMicroTaskChecklistFull(id, checklist as any);
  warnIfNotDoing(selectedTaskId.value);
  if (startSprint(selectedTaskId.value)) {
    selectedTaskId.value = '';
    open.value = false;
    enter();
  }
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

// um foco novo: a próxima pausa volta a perguntar
watch(
  () => state.value.kind,
  (kind) => {
    if (kind === 'focus' || kind === 'sprint') breakCheckedIn.value = false;
  },
);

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
  gap: 0.45rem;
  height: 42px;
  padding: 0 1rem;
  border-radius: 999px;
  border: 1.5px solid hsl(25, 30%, 35%);
  background: linear-gradient(180deg, hsl(24, 35%, 24%), hsl(20, 40%, 14%));
  color: hsl(40, 75%, 88%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.15rem;
  cursor: pointer;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.15),
    0 4px 10px rgba(0, 0, 0, 0.55);
}

.pw-toggle:hover {
  background: linear-gradient(180deg, hsl(28, 40%, 30%), hsl(22, 44%, 18%));
}

.pw-toggle.is-running {
  border-color: hsl(42, 80%, 58%);
}

.pw-time {
  font-variant-numeric: tabular-nums;
}

/* o painel é um papel escrito à tinta, como a lista de alertas e os registros dos tomos */
.pw-panel {
  --ink: #241002;
  --ink-soft: #3f220a;
  --seal-red: #8e1408;
  order: -1;
  width: min(360px, calc(100vw - 28px));
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  padding: 1.1rem 1.3rem 1.2rem;
  border: 2px solid rgba(36, 16, 2, 0.5);
  border-radius: 7px 11px 8px 10px;
  background: linear-gradient(180deg, #f6e8c3, #e6cf9a);
  color: var(--ink);
  font-family: 'IM Fell English', Georgia, serif;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.6);
}

.pw-kind {
  margin: 0;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.15rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-align: center;
  color: var(--ink-soft);
}

.pw-task {
  margin: 0;
  font-size: 1.35rem;
  line-height: 1.2;
  text-align: center;
  color: var(--ink);
}

.pw-clock {
  margin: 0;
  font-size: 3.2rem;
  line-height: 1;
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

.pw-bar {
  height: 8px;
  border: 1px solid rgba(36, 16, 2, 0.35);
  background: rgba(36, 16, 2, 0.12);
}

.pw-bar > span,
.focus-bar > span {
  display: block;
  height: 100%;
  background: hsl(42, 80%, 50%);
  transition: width 0.9s linear;
}

.pw-bar > span {
  background: linear-gradient(180deg, #b8431f, #8e1408);
}

.pw-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.15rem;
  color: var(--ink-soft);
}

.pw-input {
  padding: 0.5rem 0.65rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
  font-family: 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  color: var(--ink);
}

.pw-input:focus {
  border-color: var(--seal-red);
  outline: none;
}

.pw-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

/* botão do papel: etiqueta de tinta; o principal é a faixa vermelha de pontas recortadas */
.pw-btn {
  flex: 1 1 auto;
  height: 40px;
  padding: 0 1rem;
  border: 2px solid rgba(36, 16, 2, 0.45);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
  color: var(--ink);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.15rem;
  cursor: pointer;
}

.pw-btn:hover:not(:disabled) {
  border-color: var(--seal-red);
  background: #fff6da;
}

.pw-btn--main {
  border: 0;
  border-radius: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%);
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

.pw-btn--main:hover:not(:disabled) {
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #a63523, #6b1a10);
  filter: brightness(1.1);
}

.pw-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.pw-note {
  margin: 0;
  font-size: 1.05rem;
  font-style: italic;
}

.pw-check-in {
  padding-top: 0.7rem;
  border-top: 2px solid rgba(36, 16, 2, 0.25);
}

.pw-switch {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding-top: 0.7rem;
  border-top: 2px solid rgba(36, 16, 2, 0.25);
}

/* modo foco: um salão escuro à luz de vela, só com o relógio e a missão */
.focus-screen {
  position: fixed;
  inset: 0;
  z-index: 9000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.2rem;
  padding: 2rem;
  overflow-y: auto;
  background:
    radial-gradient(ellipse at 50% 42%, rgba(120, 62, 18, 0.35) 0%, rgba(10, 6, 4, 0) 62%),
    rgba(10, 6, 4, 0.97);
  color: hsl(38, 65%, 86%);
  font-family: 'IM Fell English', Georgia, serif;
}

.focus-check-in {
  width: min(420px, 90vw);
  padding: 0.7rem 0.9rem 0.8rem;
  border: 1px solid hsla(42, 70%, 60%, 0.55);
  border-radius: 10px;
  color: #3a1d0a;
  background: linear-gradient(180deg, #f6e7c4, #e9d2a0);
  box-shadow:
    0 0 0 3px rgba(10, 6, 4, 0.6),
    0 0 24px rgba(230, 170, 60, 0.25);
  text-align: center;
}

.focus-kind {
  margin: 0;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  font-size: 1.2rem;
  color: hsl(42, 70%, 66%);
}

/* o relógio dentro de um anel que se enche com o tempo */
.focus-ring {
  position: relative;
  display: grid;
  place-items: center;
  width: min(440px, 78vw, 52vh);
  aspect-ratio: 1;
}

.focus-ring svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.ring-track,
.ring-progress {
  fill: none;
  stroke-width: 6;
}

.ring-track {
  stroke: hsla(30, 45%, 40%, 0.28);
}

.ring-progress {
  stroke: hsl(42, 80%, 54%);
  stroke-linecap: round;
  transition: stroke-dashoffset 0.9s linear;
  filter: drop-shadow(0 0 6px rgba(230, 170, 60, 0.55));
}

.focus-clock {
  margin: 0;
  font-size: clamp(3.2rem, 11vw, 6.4rem);
  font-family: var(--font-guild-title, serif);
  font-variant-numeric: tabular-nums;
}

.focus-quest {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
  max-width: min(640px, 90vw);
  text-align: center;
}

.focus-task {
  margin: 0;
  font-size: clamp(1.6rem, 3.6vw, 2.4rem);
  line-height: 1.15;
  color: hsl(40, 75%, 90%);
}

.focus-desc {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 700;
  font-style: italic;
  line-height: 1.4;
  color: hsl(38, 50%, 85%);
}

/* checklist lateral: um papel escrito à tinta ao lado do relógio (embaixo, em tela estreita) */
.focus-finish {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  margin: 0.6rem 0 0;
  color: hsl(40, 75%, 88%);
  font-family: 'IM Fell English', Georgia, serif;
}

.focus-finish p {
  margin: 0;
}

.focus-checklist {
  position: fixed;
  right: clamp(16px, 3vw, 48px);
  top: 50%;
  transform: translateY(-50%);
  width: min(380px, 28vw);
  max-height: 70vh;
  overflow-y: auto;
  padding: 1rem 1.1rem 1.1rem;
  border: 2px solid rgba(36, 16, 2, 0.5);
  border-radius: 7px 11px 8px 10px;
  background: linear-gradient(180deg, #f6e8c3, #e6cf9a);
  color: #241002;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.6);
}

.focus-checklist h3 {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 0 0 0.5rem;
  padding-bottom: 0.3rem;
  border-bottom: 2px solid rgba(36, 16, 2, 0.3);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.5rem;
  font-weight: 400;
}

.focus-checklist-count {
  font-size: 1.1rem;
  color: #3f220a;
}

.focus-checklist ul {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.focus-checklist label {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  /* a IM Fell só tem o peso normal: o negrito vem do navegador, e o traço extra engrossa as letras finas */
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.4;
  -webkit-text-stroke: 0.4px currentColor;
  cursor: pointer;
}

.focus-checklist input[type='checkbox'] {
  flex: none;
  width: 1.5rem;
  height: 1.5rem;
  margin-top: 0.2rem;
  accent-color: #8e1408;
  cursor: pointer;
}

.focus-checklist li.is-done span {
  text-decoration: line-through;
  color: #6b5238;
}

@media (max-width: 1100px) {
  .focus-checklist {
    position: static;
    transform: none;
    width: min(480px, 90vw);
    max-height: none;
  }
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

/* na tela escura os botões do painel (creme, texto herdado) ficavam sem leitura: aqui são de madeira escura */
.focus-actions .pw-btn {
  flex: 0 0 auto;
  height: 44px;
  padding: 0 1.3rem;
  border: 1.5px solid hsl(30, 45%, 45%);
  border-radius: 8px;
  background: linear-gradient(180deg, hsl(26, 38%, 30%), hsl(20, 42%, 18%));
  color: hsl(40, 75%, 90%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.25rem;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}

.focus-actions .pw-btn:hover {
  background: linear-gradient(180deg, hsl(28, 42%, 38%), hsl(22, 45%, 24%));
}

.focus-actions .pw-btn--main {
  border-color: rgba(36, 16, 2, 0.6);
  background: linear-gradient(180deg, #8f2a1b, #5a130b);
  color: #f8e3b4;
}

.focus-actions .pw-btn--main:hover {
  background: linear-gradient(180deg, #a63523, #6b1a10);
}

/* celular: o botão sobe para não ficar por cima da prancha de ações e das barras de baixo (como o da navegação de salas) */
@media (max-width: 768px) {
  .pw-root {
    left: 12px;
    bottom: calc(86px + env(safe-area-inset-bottom, 0px));
  }

  .pw-toggle {
    height: 44px;
  }

  .pw-panel {
    width: min(360px, calc(100vw - 24px));
  }

  .focus-screen {
    gap: 0.9rem;
    padding: 1rem;
  }

  .focus-desc {
    font-size: 1.25rem;
  }

  .focus-checklist label {
    font-size: 1.3rem;
  }

  .focus-actions .pw-btn {
    height: 48px;
  }
}
</style>
