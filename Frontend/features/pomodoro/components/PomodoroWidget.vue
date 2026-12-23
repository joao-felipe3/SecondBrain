<template>
  <!-- Modo foco: tela só com o relógio e a missão, num salão à luz de vela -->
  <div
    v-if="isFocusMode"
    class="focus-screen"
    :class="{ 'is-break': isBreak, 'has-camp': isBreak && hasCamp }"
    :style="isBreak ? campBackdrop : undefined"
    role="dialog"
    aria-label="Modo foco"
  >
    <CombatStage v-if="!isBreak" focus-presentation :quest-task-id="state.taskId" :paused="isPaused" />

    <header class="focus-quest focus-plaque">
      <span class="focus-quest-label">{{ isBreak ? refugeLabel : 'Missão atual' }}</span>
      <p class="focus-task">
        {{ activeTask?.name ?? (isBreak ? 'Recupere suas energias' : 'Sua jornada continua') }}
      </p>
      <p v-if="activeTask?.description" class="focus-desc">{{ activeTask.description }}</p>
      <p v-if="activeTask?.successCriteria" class="focus-desc">
        Critério: {{ activeTask.successCriteria }}
      </p>
      <div v-if="!isBreak" class="focus-intrusion-bar">
        <input
          v-model="intrusionInput"
          type="text"
          maxlength="140"
          placeholder="Pensamento intrusivo? Anote e volte ao foco..."
          @keydown.enter.prevent="onCaptureIntrusion"
        />
        <button type="button" class="pw-btn" @click="onCaptureIntrusion">Capturar</button>
        <span v-if="inSessionIntrusions.length" class="focus-intrusion-count">
          {{ inSessionIntrusions.length }} capturada(s)
        </span>
      </div>
    </header>

    <section class="focus-clock-panel" :aria-label="`${kindLabel}: ${display}`">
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
        <div class="focus-clock-wrap">
          <span class="focus-clock-caption">{{ isBreak ? 'PAUSA' : 'TEMPO RESTANTE' }}</span>
          <p class="focus-clock" aria-live="off">{{ display }}</p>
        </div>
      </div>
    </section>

    <!-- fim de um foco completo (item 2, P-02): a pausa começa e é a hora natural de marcar como está o dia -->
    <CheckInPicker
      v-if="showBreakCheckIn"
      compact
      class="focus-check-in"
      title="Foco completo. Como está o seu dia?"
      @checked="breakCheckedIn = true"
    />

    <AdventureCamp v-if="isBreak" class="focus-camp" />
    <PanoramicBreakCard
      v-if="isBreak"
      class="focus-panoramic"
      :blocked-domains="appSettings.breakBlockedDomains ?? []"
    />

    <div class="focus-bar" aria-hidden="true">
      <span :style="{ width: `${Math.round(progress * 100)}%` }"></span>
    </div>

    <!-- checklist na lateral: dá para marcar os passos sem sair do foco -->
    <aside v-if="steps.length" class="focus-checklist" aria-label="Checklist da missão">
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
              @change="toggleStep(step, $event.target as HTMLInputElement)"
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
      <button
        v-if="
          !isBreak && state.kind !== 'maker' && (guidedSessionActive || inSessionIntrusions.length > 0)
        "
        type="button"
        class="pw-btn"
        @click="openGuidedDebrief"
      >
        Encerrar com debrief
      </button>
      <button type="button" class="pw-btn pw-btn--main" @click="exit">
        {{ isPhone ? 'Sair' : 'Sair do foco (Esc)' }}
      </button>
    </div>

    <p class="focus-scene-caption" aria-hidden="true">
      {{ sceneCaption }}
    </p>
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

    <!-- no celular o painel é uma folha: tocar fora fecha -->
    <div v-if="open" class="pw-scrim" aria-hidden="true" @click="open = false"></div>
    <div v-if="open" class="pw-panel" role="dialog" aria-label="Pomodoro">
      <DeepWorkScoreBadge
        :minutes-today="deepWorkToday.minutesToday"
        :target-minutes="deepWorkToday.targetMinutes"
        :reached-four-hours="deepWorkToday.reachedFourHours"
        :enabled="appSettings.enabledModules.deepWorkScore"
      />
      <!-- sem sessão: abas curtas por modo (Foco | Sprint 2m) -->
      <template v-if="isIdle">
        <div class="pw-mode-tabs" role="tablist" aria-label="Modo de sessão">
          <button
            type="button"
            role="tab"
            class="pw-mode-tab"
            :class="{ 'is-active': panelMode === 'focus' }"
            :aria-selected="panelMode === 'focus'"
            @click="panelMode = 'focus'"
          >
            Foco
          </button>
          <button
            type="button"
            role="tab"
            class="pw-mode-tab"
            :class="{ 'is-active': panelMode === 'sprint' }"
            :aria-selected="panelMode === 'sprint'"
            @click="panelMode = 'sprint'"
          >
            Sprint 2m
          </button>
        </div>

        <label class="pw-field">
          <span>Tarefa</span>
          <select v-model="selectedTaskId" class="pw-input" aria-label="Tarefa">
            <option value="">Escolha uma missão…</option>
            <option v-for="task in candidates" :key="task._id" :value="task._id">{{ task.name }}</option>
          </select>
        </label>

        <template v-if="panelMode === 'sprint'">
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
              @click="onStartSprint"
            >
              Começar em 2 minutos
            </button>
          </div>
        </template>

        <template v-else>
          <QuestPicker v-if="selectedTaskId && !adventure.off.value" v-model="questKind" />
          <div class="pw-actions">
            <button
              type="button"
              class="pw-btn pw-btn--main"
              :disabled="!selectedTaskId"
              @click="onStartFocus"
            >
              Iniciar foco ({{ config.focusSeconds / 60 }} min)
            </button>
          </div>
          <div class="pw-maker-row">
            <button type="button" class="pw-btn" :disabled="!selectedTaskId" @click="onOpenMaker">
              Bloco Maker
            </button>
            <button
              type="button"
              class="pw-btn"
              @click="
                executionOverlayPhase = 'setup';
                executionOverlayOpen = true;
                open = false;
              "
            >
              Execução Guiada
            </button>
          </div>
        </template>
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

        <AdventureCamp v-if="isBreak" />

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
  <ExecutionModeOverlay
    :open="executionOverlayOpen"
    :phase="executionOverlayPhase"
    :tasks="openTasks"
    :initial-task-id="selectedTaskId || null"
    :focus-minutes="Math.max(1, Math.round(config.focusSeconds / 60))"
    :deep-mission-min-difficulty="appSettings.deepMissionMinDifficulty"
    :deep-mission-min-pomodoros="appSettings.deepMissionMinPomodoros"
    :intrusions="inSessionIntrusions"
    :validate-start="validateSessionStart"
    @close="executionOverlayOpen = false"
    @start="onExecutionStart"
    @debrief="onExecutionDebrief"
  />
  <!-- fora da tela de foco: um sprint concluído fecha a tela, e o feedback continua aberto -->
  <CompletionFeedbackModal
    :is-open="!!feedbackTask"
    :task="feedbackTask"
    :z-index="9600"
    @close="feedbackTask = null"
    @confirmed="onFeedbackConfirmed"
  />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useTaskStore } from '~/stores/task';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { notify } from '~/composables/ui/useNotice';
import { useFocusPanel } from '~/composables/ui/useFocusPanel';
import { usePomodoro } from '~/composables/usePomodoro';
import { useCombatSocket } from '~/composables/useCombatSocket';
import AdventureCamp from '~/features/adventure/components/AdventureCamp.vue';
import { regionOf } from '~/features/adventure/composables/regions';
import QuestPicker from '~/features/adventure/components/QuestPicker.vue';
import { useAdventure, type QuestKind } from '~/features/adventure/composables/useAdventure';
import CombatStage from '~/features/hero/components/CombatStage.vue';
import CheckInPicker from '~/features/pomodoro/components/CheckInPicker.vue';
import MakerBlockDialog from '~/features/pomodoro/components/MakerBlockDialog.vue';
import MakerCooldownDialog from '~/features/pomodoro/components/MakerCooldownDialog.vue';
import MakerInterruptButton from '~/features/pomodoro/components/MakerInterruptButton.vue';
import DeepWorkScoreBadge from '~/features/pomodoro/components/DeepWorkScoreBadge.vue';
import PanoramicBreakCard from '~/features/pomodoro/components/PanoramicBreakCard.vue';
import ExecutionModeOverlay from '~/features/pomodoro/components/ExecutionModeOverlay.vue';
import CompletionFeedbackModal from '~/features/tasks/components/modals/CompletionFeedbackModal.vue';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { vibrate } from '~/composables/ui/useHaptics';
import { useSettings } from '~/composables/useSettings';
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

const { isPhone } = usePhoneLayout();
const taskStore = useTaskStore();
const { effective: appSettings } = useSettings();
const {
  state,
  config,
  display,
  progress,
  isIdle,
  isRunning,
  isPaused,
  isBreak,
  inSessionIntrusions,
  deepWorkToday,
  init,
  tick,
  startFocus,
  startMaker,
  startSprint,
  pause,
  resume,
  skip,
  finishEarly,
  switchTask,
  refreshDeepWorkToday,
  validateSessionStart,
  addSessionIntrusion,
  clearSessionIntrusions,
} = usePomodoro();
const { isFocusMode, enter, exit } = useFocusMode();
const executionOverlayOpen = ref(false);
const executionOverlayPhase = ref<'setup' | 'debrief'>('setup');
const guidedSessionActive = ref(false);
const panelMode = ref<'focus' | 'sprint'>('focus');
const intrusionInput = ref('');

function onCaptureIntrusion() {
  if (!intrusionInput.value.trim()) return;
  addSessionIntrusion(intrusionInput.value);
  intrusionInput.value = '';
  notify('Pensamento capturado na Caixa de Descarga.');
}

function onExecutionStart(payload: {
  taskId: string;
  mode: 'focus' | 'maker';
  intention: string;
  successCriteria: string;
}) {
  if (payload.successCriteria) {
    const task = (taskStore.tasks as any[]).find((t) => (t._id ?? t.id) === payload.taskId);
    if (task) task.successCriteria = payload.successCriteria;
  }
  if (payload.mode === 'maker') {
    startMaker(payload.taskId, 60, { intention: payload.intention || null });
  } else {
    startFocus(payload.taskId);
  }
  guidedSessionActive.value = true;
  executionOverlayOpen.value = false;
  open.value = false;
  enter();
}

function openGuidedDebrief() {
  executionOverlayPhase.value = 'debrief';
  executionOverlayOpen.value = true;
}

async function onExecutionDebrief(payload: { progress: string; blocker: string }) {
  guidedSessionActive.value = false;
  if (payload.progress || payload.blocker || inSessionIntrusions.value.length) {
    notify('Debrief registrado.');
  }
  clearSessionIntrusions();
  await skip();
  exit();
}
const { snapshot: character } = useCharacter();
const maker = useMakerBlock();
const adventure = useAdventure();
const hasCamp = computed(() => !!(adventure.view.value?.quest && adventure.view.value.camp));
const campRegion = computed(() => regionOf(adventure.view.value?.region));
const refugeLabel = computed(() =>
  hasCamp.value ? `Acampamento ${campRegion.value.at}` : 'Refúgio da dungeon',
);
/** fora da floresta, o fundo da pausa é o cenário da região */
const campBackdrop = computed(() => {
  const scene = hasCamp.value && campRegion.value.scene;
  return scene
    ? {
        backgroundImage: `linear-gradient(rgba(10, 6, 4, 0.45), rgba(10, 6, 4, 0.45)), url(/sprites/scenes/${scene.walk}.webp)`,
      }
    : undefined;
});
const questKind = ref<QuestKind | ''>('');
const sceneCaption = computed(() => {
  if (isBreak.value) return 'Um momento de descanso entre batalhas';
  const quest = adventure.view.value?.quest;
  return quest?.kind === 'gather' && quest.taskId === state.value.taskId
    ? 'A coleta segue enquanto você mantém o foco'
    : 'A batalha avança enquanto você mantém o foco';
});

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

const { isOpen: open, taskId: selectedTaskId } = useFocusPanel();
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

const { playQuillScratchSound, playWaxStampSound } = useGuildAudio();

/** tarefa recém-concluída no foco, à espera do feedback de conclusão (o mesmo painel do mural) */
const feedbackTask = ref<any>(null);

/** A missão ficou pronta: encerra o foco (completo, com o tempo real), conclui a tarefa e pede o feedback. */
async function onFinishTask() {
  const id = state.value.taskId;
  if (!id) return;
  const task = activeTask.value;
  await finishEarly();
  const concluded = await taskStore.concludeTask(id);
  if (!concluded) {
    notify('Não foi possível concluir a missão. Tente de novo pelo mural.', 'error');
    return;
  }
  playWaxStampSound();
  vibrate('stamp');
  feedbackTask.value = { ...task, ...concluded, _id: id };
}

function onFeedbackConfirmed() {
  feedbackTask.value = null;
  notify('Feedback registrado!', 'success');
}

/** Com o feedback aberto, o Esc fecha só o painel e não a tela de foco. */
function onEscape(event: KeyboardEvent) {
  if (!feedbackTask.value) handleFocusEscape(event);
}

async function toggleStep(step: { index: number; completed: boolean }, box: HTMLInputElement) {
  /** aceito: a pena risca; recusado: avisa e desfaz a marca, que o navegador já desenhou */
  const settle = (saved: unknown, done = true): boolean => {
    if (!saved) {
      box.checked = step.completed;
      notify('Não foi possível marcar o passo. Tente de novo.', 'error');
    } else if (done) playQuillScratchSound();
    return Boolean(saved);
  };
  const task = activeTask.value;
  const id = task?._id;
  if (!id || !Array.isArray(task.checklist)) return;
  if (typeof task.checklist[step.index] === 'string') {
    // passo antigo, só texto: o servidor espera objetos, então grava a lista inteira convertida
    const full = task.checklist.map((item: any, index: number) => {
      const asObject = typeof item === 'string' ? { item, completed: false } : { ...item };
      return index === step.index ? { ...asObject, completed: true } : asObject;
    });
    if (!settle(await taskStore.updateMicroTaskChecklistFull(id, full))) return;
    void useCombatSocket()
      .triggerChecklistCriticalStrike(id, String(step.index))
      .catch(() => undefined);
    return;
  }
  const nextDone = !step.completed;
  const saved = await taskStore.updateMicroTaskChecklistItem(id, step.index, nextDone);
  if (settle(saved, nextDone) && nextDone) {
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
  const taskId = selectedTaskId.value;
  if (startFocus(taskId)) {
    void adventure.setQuest(questKind.value, taskId);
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
  const taskId = maker.taskId.value;
  if (maker.launchMaker()) {
    void adventure.setQuest(questKind.value, taskId);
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
  if (checklist && !(await taskStore.updateMicroTaskChecklistFull(id, checklist as any))) {
    notify('O passo do sprint não entrou no checklist. O sprint começa assim mesmo.', 'error');
  }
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
  void refreshDeepWorkToday();
  window.addEventListener('keydown', onEscape);
  document.addEventListener('visibilitychange', onVisible);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onEscape);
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
  /* com o acampamento aberto o painel passa da tela do celular: rola por dentro */
  max-height: calc(100dvh - 130px);
  overflow-y: auto;
  padding: 1.1rem 1.3rem 1.2rem;
  border: 2px solid rgba(36, 16, 2, 0.5);
  border-radius: 7px 11px 8px 10px;
  background: linear-gradient(180deg, #f6e8c3, #e6cf9a);
  color: var(--ink);
  font-family: 'IM Fell English', Georgia, serif;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.6);
}

.pw-panel > * {
  flex-shrink: 0;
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
  display: block;
  padding: 0;
  overflow-y: auto;
  background:
    linear-gradient(180deg, rgba(12, 8, 6, 0.52), transparent 43%, rgba(10, 6, 4, 0.78)),
    url('/sprites/scenes/masmorra-focus.webp') center / cover no-repeat,
    #120d0a;
  color: hsl(38, 65%, 86%);
  font-family: 'IM Fell English', Georgia, serif;
}

.focus-screen::before {
  position: fixed;
  inset: 14px;
  z-index: 8;
  border: 1px solid rgba(220, 166, 83, 0.38);
  border-radius: 16px;
  box-shadow:
    inset 0 0 110px rgba(8, 4, 2, 0.5),
    0 0 0 1px rgba(15, 8, 5, 0.7);
  content: '';
  pointer-events: none;
}

.focus-screen.is-break {
  background:
    linear-gradient(180deg, rgba(69, 44, 24, 0.36), rgba(18, 12, 8, 0.54)),
    url('/sprites/scenes/masmorra-focus.webp') center / cover no-repeat,
    #120d0a;
}

/* com aventura, a pausa acontece no acampamento (cenário provisório: scripts/adventure/camp_scene.py) */
.focus-screen.is-break.has-camp {
  background:
    linear-gradient(180deg, rgba(8, 8, 16, 0.25), transparent 45%, rgba(10, 6, 4, 0.55)),
    url('/sprites/adventure/acampamento-floresta.webp') center / cover no-repeat,
    #0c0e1a;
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

.focus-screen > .focus-camp {
  position: fixed;
  z-index: 7;
  bottom: clamp(96px, 14vh, 150px);
  left: 50%;
  width: min(1080px, 94vw);
  max-height: 46vh;
  transform: translateX(-50%);
}

.focus-screen > .focus-check-in {
  position: fixed;
  z-index: 6;
  top: 26vh;
  left: 50%;
  transform: translateX(-50%);
}

/* no acampamento o meio da tela é da cena: o check-in vai para o canto */
.focus-screen.has-camp > .focus-check-in {
  top: clamp(24px, 4vh, 48px);
  right: clamp(24px, 3vw, 48px);
  left: auto;
  width: min(300px, 26vw);
  transform: none;
}

.pw-mode-tabs {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.3rem;
  padding: 0.2rem;
  border-radius: 8px;
  background: rgba(139, 69, 19, 0.1);
}
.pw-mode-tab {
  padding: 0.32rem 0.45rem;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #5c3a1e;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}
.pw-mode-tab.is-active {
  background: #6b2416;
  color: #f8e3b4;
}

.focus-screen > .focus-panoramic {
  position: fixed;
  z-index: 6;
  top: clamp(190px, 25vh, 250px);
  left: clamp(30px, 5vw, 82px);
  width: min(380px, 30vw);
}

.focus-screen > .focus-panoramic.has-overlay {
  z-index: 3000;
}

.focus-intrusion-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  width: 100%;
  margin-top: 0.55rem;
}

.focus-intrusion-bar input {
  flex: 1 1 160px;
  min-width: 0;
  padding: 0.3rem 0.55rem;
  border: 1px solid rgba(215, 173, 105, 0.45);
  border-radius: 6px;
  background: rgba(12, 8, 5, 0.72);
  color: #f4e4bc;
  font-size: 0.82rem;
}

.focus-intrusion-bar .pw-btn {
  padding: 0.28rem 0.6rem;
  border: 1px solid rgba(215, 173, 105, 0.55);
  border-radius: 6px;
  background: rgba(139, 69, 19, 0.72);
  color: #f4e4bc;
  font-size: 0.8rem;
  cursor: pointer;
}

.focus-intrusion-count {
  font-size: 0.75rem;
  color: #d5a65e;
}

.focus-kind {
  margin: 0;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  font-size: 0.9rem;
  color: hsl(42, 70%, 72%);
  text-shadow: 0 2px 12px #000;
}

.focus-plaque {
  position: fixed;
  z-index: 5;
  top: clamp(28px, 5vh, 64px);
  left: clamp(30px, 5vw, 82px);
  align-items: flex-start;
  width: min(440px, 32vw);
  padding: 1rem 1.35rem 1.1rem;
  border: 1px solid rgba(215, 173, 105, 0.58);
  border-left: 4px solid #a6532a;
  background: linear-gradient(110deg, rgba(22, 14, 10, 0.92), rgba(34, 22, 14, 0.74));
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.44),
    inset 0 1px rgba(255, 224, 164, 0.12);
  text-align: left;
}

.focus-plaque .focus-task {
  font-size: clamp(1.25rem, 2vw, 1.9rem);
}
.focus-plaque .focus-desc {
  margin-top: 0.35rem;
  font-size: 1rem;
}

/* o relógio dentro de um anel que se enche com o tempo */
.focus-ring {
  position: relative;
  display: grid;
  place-items: center;
  width: clamp(190px, 20vw, 290px);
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
  font-size: clamp(3rem, 8vw, 5.2rem);
  font-family: var(--font-guild-title, serif);
  font-variant-numeric: tabular-nums;
}

.focus-clock-wrap {
  position: relative;
  z-index: 1;
  display: grid;
  justify-items: center;
  gap: 0.05rem;
  padding: 1.2rem;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(42, 21, 11, 0.78),
    rgba(23, 12, 8, 0.28) 70%,
    transparent 72%
  );
  text-shadow: 0 3px 16px #130904;
}

.focus-clock-caption {
  color: rgba(241, 202, 133, 0.75);
  font:
    700 0.62rem/1.2 'IM Fell English SC',
    Georgia,
    serif;
  letter-spacing: 0.22em;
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
  font-size: clamp(1.3rem, 2.6vw, 2rem);
  line-height: 1.15;
  color: hsl(40, 75%, 90%);
}

.focus-quest-label {
  color: #d5a65e;
  font:
    700 0.65rem/1.2 'IM Fell English SC',
    Georgia,
    serif;
  letter-spacing: 0.24em;
  text-transform: uppercase;
}

.focus-clock-panel {
  position: fixed;
  z-index: 5;
  top: clamp(18px, 3vh, 42px);
  left: 50%;
  display: grid;
  justify-items: center;
  transform: translateX(-50%);
  filter: drop-shadow(0 8px 22px rgba(0, 0, 0, 0.55));
}

.focus-clock-panel .focus-kind {
  margin: 0 0 -0.45rem;
}

.focus-desc {
  margin: 0;
  font-size: 1.1rem;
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
  z-index: 5;
  right: clamp(30px, 4vw, 68px);
  top: 50%;
  transform: translateY(-50%);
  width: min(350px, 27vw);
  max-height: 66vh;
  overflow-y: auto;
  padding: 1rem 1.1rem 1.1rem;
  border: 1px solid #c69b5c;
  border-radius: 4px;
  background: linear-gradient(145deg, #f3e2b9, #dfc58f);
  color: #241002;
  box-shadow:
    0 0 0 5px rgba(35, 20, 11, 0.86),
    0 0 0 6px rgba(191, 139, 68, 0.45),
    0 16px 42px rgba(0, 0, 0, 0.7);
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
  font-size: 1.12rem;
  font-weight: 700;
  line-height: 1.35;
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
    right: 24px;
    width: min(360px, 35vw);
    max-height: 56vh;
  }

  .focus-plaque {
    left: 24px;
    width: min(320px, 34vw);
  }
  .focus-ring {
    width: clamp(170px, 22vw, 230px);
  }
}

.focus-bar {
  position: fixed;
  z-index: 6;
  bottom: 100px;
  left: 50%;
  width: min(520px, 42vw);
  transform: translateX(-50%);
  height: 5px;
  overflow: hidden;
  border-radius: 5px;
  background: rgba(232, 193, 127, 0.17);
  box-shadow: 0 0 0 1px rgba(193, 142, 78, 0.2);
}

.focus-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #9d4a1f, #e8b74f);
  box-shadow: 0 0 12px rgba(232, 183, 79, 0.55);
  transition: width 0.8s linear;
}

.focus-screen :deep(.combat-stage) {
  position: fixed;
  inset: 0;
  z-index: 0;
  width: auto;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.focus-screen :deep(.combat-stage.is-focus-presentation::before) {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--stage-backdrop, url('/sprites/scenes/masmorra-focus.webp')) center / cover no-repeat;
  content: '';
  image-rendering: pixelated;
}

.focus-screen :deep(.combat-stage.is-focus-presentation .stage-bar) {
  position: absolute;
  z-index: 3;
  top: 20px;
  right: 24px;
  width: auto;
  max-width: min(460px, 40vw);
  padding: 0.55rem 0.8rem;
  border: 1px solid rgba(215, 173, 105, 0.42);
  border-radius: 999px;
  background: rgba(18, 12, 9, 0.77);
  box-shadow: 0 5px 20px rgba(0, 0, 0, 0.38);
  color: #f3dfbb;
}

.focus-screen :deep(.combat-stage.is-focus-presentation .stage-arena) {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  margin: 0;
  overflow: hidden;
  background: transparent;
}

.focus-screen :deep(.combat-stage.is-focus-presentation .pixel-arena-frame) {
  width: min(100vw, 177.78vh);
  aspect-ratio: 16 / 9;
  filter: drop-shadow(0 18px 60px rgba(0, 0, 0, 0.42));
}

.focus-screen :deep(.combat-stage.is-focus-presentation .pixel-viewport) {
  margin: 0 auto;
  outline: 1px solid rgba(237, 176, 84, 0.15);
}

.focus-screen :deep(.combat-stage.is-focus-presentation .minimal-toggle) {
  color: #f0d5a5;
}

.focus-screen :deep(.combat-stage.is-focus-presentation .boss-hp-wrap),
.focus-screen :deep(.combat-stage.is-focus-presentation .gate-note) {
  position: absolute;
  z-index: 3;
  right: clamp(30px, 4vw, 68px);
  bottom: 30px;
  width: min(350px, 27vw);
  padding: 0.75rem 1rem;
  border: 1px solid rgba(215, 173, 105, 0.42);
  background: rgba(18, 12, 9, 0.82);
  color: #f3dfbb;
}

.focus-screen :deep(.combat-stage.is-focus-presentation .gate-note) {
  bottom: 100px;
}

.focus-screen :deep(.combat-stage.is-focus-presentation .energy-recovery-hint) {
  position: absolute;
  z-index: 4;
  bottom: 118px;
  left: clamp(30px, 4vw, 68px);
  width: min(360px, 28vw);
  padding: 0.7rem 0.9rem;
  background: rgba(34, 22, 12, 0.9);
  font-size: 0.85rem;
}

.focus-finish {
  position: fixed;
  z-index: 7;
  bottom: 148px;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.65rem 1rem;
  border: 1px solid rgba(215, 173, 105, 0.54);
  background: rgba(18, 12, 9, 0.9);
}

.focus-actions {
  position: fixed;
  z-index: 7;
  bottom: 28px;
  left: 50%;
  width: min(94vw, 980px);
  padding: 0.65rem;
  border: 1px solid rgba(215, 173, 105, 0.48);
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(46, 29, 18, 0.94), rgba(20, 12, 9, 0.96));
  box-shadow:
    0 14px 36px rgba(0, 0, 0, 0.58),
    inset 0 1px rgba(255, 224, 164, 0.1);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
  transform: translateX(-50%);
}

.focus-scene-caption {
  position: fixed;
  z-index: 4;
  bottom: 108px;
  left: 50%;
  margin: 0;
  color: rgba(255, 225, 177, 0.76);
  font-size: 0.82rem;
  font-style: italic;
  text-shadow: 0 2px 8px #000;
  transform: translateX(-50%);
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

.pw-scrim {
  display: none;
}

html.is-phone .pw-scrim {
  display: block;
  position: fixed;
  inset: 0 0 var(--phone-bar);
  background: #000000a6;
}

/* celular: quem abre o painel é o Foco da barra de baixo, e ele vira uma folha logo acima dela */
html.is-phone .pw-root {
  right: 0;
  bottom: var(--phone-bar);
  left: 0;
  z-index: 880;
  align-items: stretch;
}

html.is-phone .pw-toggle {
  display: none;
}

html.is-phone .pw-panel {
  box-sizing: border-box;
  width: 100%;
  position: relative;
  z-index: 1;
  max-width: 720px;
  max-height: calc(100dvh - var(--phone-bar) - 24px);
  margin: 0 auto;
  border-width: 2px 0 0;
  border-radius: 18px 18px 0 0;
}

@media (max-width: 768px) {
  .pw-toggle {
    height: 44px;
  }

  .pw-panel {
    width: min(360px, calc(100vw - 24px));
  }

  .focus-screen {
    overflow-y: auto;
  }

  .focus-screen::before {
    inset: 6px;
    border-radius: 12px;
  }

  /* missão e relógio um embaixo do outro: um nome de missão comprido empurra o relógio, sem cobrir */
  .focus-plaque {
    position: relative;
    top: auto;
    left: auto;
    max-width: none;
    width: auto;
    margin: 18px 18px 0;
    padding: 0.55rem 0.8rem;
  }
  .focus-plaque .focus-task {
    font-size: 1.1rem;
  }
  .focus-plaque .focus-desc {
    display: none;
  }
  .focus-clock-panel {
    position: relative;
    top: auto;
    left: auto;
    width: max-content;
    margin: 12px auto 0;
    transform: none;
  }
  .focus-clock-panel .focus-kind {
    font-size: 0.72rem;
  }
  .focus-ring {
    width: 174px;
  }
  .focus-clock {
    font-size: 3rem;
  }

  .focus-screen :deep(.combat-stage.is-focus-presentation .stage-bar) {
    top: auto;
    bottom: 94px;
    left: 50%;
    width: calc(100vw - 32px);
    max-width: none;
    justify-content: center;
    border-radius: 10px;
    transform: translateX(-50%);
  }
  .focus-screen :deep(.combat-stage.is-focus-presentation .pixel-arena-frame) {
    width: min(100vw, 177.78vh);
  }
  .focus-screen :deep(.combat-stage.is-focus-presentation .boss-hp-wrap),
  .focus-screen :deep(.combat-stage.is-focus-presentation .gate-note),
  .focus-screen :deep(.combat-stage.is-focus-presentation .energy-recovery-hint) {
    display: none;
  }
  .focus-screen > .focus-check-in {
    top: 300px;
    width: calc(100vw - 40px);
  }
  .pw-mode-tabs {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.3rem;
    padding: 0.2rem;
    border-radius: 8px;
    background: rgba(139, 69, 19, 0.1);
  }
  .pw-mode-tab {
    padding: 0.32rem 0.45rem;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #5c3a1e;
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
  }
  .pw-mode-tab.is-active {
    background: #6b2416;
    color: #f8e3b4;
  }

  .focus-screen > .focus-panoramic {
    position: static;
    width: calc(100vw - 32px);
    margin: 0.5rem auto;
  }
  .focus-checklist {
    top: auto;
    right: 16px;
    bottom: 158px;
    left: 16px;
    width: auto;
    max-height: 25vh;
    padding: 0.6rem 0.8rem;
    transform: none;
  }
  .focus-checklist h3 {
    margin-bottom: 0.3rem;
    font-size: 1.15rem;
  }
  .focus-checklist ul {
    gap: 0.35rem;
  }
  .focus-bar {
    bottom: 137px;
    width: calc(100vw - 52px);
  }
  .focus-finish {
    bottom: 204px;
    width: max-content;
    max-width: calc(100vw - 32px);
  }
  .focus-actions {
    bottom: 12px;
    width: calc(100vw - 24px);
    padding: 0.45rem;
    gap: 0.4rem;
  }
  .focus-scene-caption {
    display: none;
  }

  .focus-checklist label {
    font-size: 0.95rem;
  }

  .focus-actions .pw-btn {
    height: 48px;
    padding: 0 0.75rem;
    font-size: 1rem;
  }
}

/* celular deitado: missão e passos à esquerda, relógio à direita */
@media (max-height: 500px) {
  html.is-phone .focus-plaque {
    position: fixed;
    top: 14px;
    left: 14px;
    width: calc(56vw - 28px);
    margin: 0;
    padding: 0.4rem 0.8rem 0.6rem;
  }

  html.is-phone .focus-clock-panel {
    position: fixed;
    top: 20px;
    right: 8vw;
    left: auto;
    margin: 0;
    transform: none;
  }

  html.is-phone .focus-ring {
    width: 174px;
  }

  html.is-phone .focus-checklist {
    top: 150px;
    right: auto;
    bottom: 82px;
    left: 18px;
    width: calc(56vw - 34px);
    max-height: none;
    padding: 0.5rem 0.8rem;
    transform: none;
  }

  html.is-phone .focus-bar {
    display: none;
  }

  html.is-phone .focus-actions {
    bottom: 10px;
  }

  html.is-phone .focus-screen :deep(.combat-stage.is-focus-presentation .stage-bar) {
    display: none;
  }
}

/* os botões da tela de foco numa linha só: quebrando, cobriam a barra da cena */
html.is-phone .focus-actions .pw-btn {
  flex: 1 1 auto;
  padding: 0 0.4rem;
  font: 600 0.88rem var(--font-guild-body);
}

html.is-phone .focus-task {
  font-family: var(--font-guild-body);
  font-size: 1rem;
  font-weight: 600;
}

html.is-phone .focus-intrusion-bar input,
html.is-phone .focus-intrusion-bar .pw-btn,
html.is-phone .focus-checklist label {
  font-family: var(--font-guild-body);
}

html.is-phone .focus-intrusion-bar .pw-btn {
  font-size: 0.88rem;
}

html.is-phone .focus-clock-caption {
  letter-spacing: 0.06em;
  text-align: center;
  white-space: nowrap;
}

/* letra miúda da cena, no celular */
html.is-phone .focus-quest-label,
html.is-phone .focus-clock-caption {
  font-size: 0.75rem;
}
</style>
