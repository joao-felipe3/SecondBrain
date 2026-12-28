// Orquestrador do Bloco Maker (Fase 9, Fatia 5): kit -> aquecimento (60 s) -> rodando -> esfriamento (45 s) -> pronto.
// O estado é um só para o app: qualquer sala pede o bloco com `openMakerBlock`, e os diálogos ficam no widget do Pomodoro.
import { computed, ref, watch } from 'vue';
import { usePomodoro } from '~/composables/usePomodoro';
import type { MakerDebrief } from '~/composables/utils/pomodoroMachine';
import { useNextStep } from '~/features/pomodoro/composables/useNextStep';
import {
  COOLDOWN_SECONDS,
  INTERRUPTION_COOLDOWN_MIN,
  WARMUP_SECONDS,
  type InterruptionReason,
  type MakerDurationMin,
} from '~/features/pomodoro/makerMode';

export type MakerPhase = 'idle' | 'kit' | 'warmup' | 'running' | 'cooldown' | 'done';

export interface MakerKitItem {
  label: string;
  ready: boolean;
}

export interface MakerPeriodContext {
  rhythmNote?: string;
  recoveryDay?: boolean;
}

const phase = ref<MakerPhase>('idle');
const taskId = ref<string>('');
const durationMin = ref<MakerDurationMin>(90);
const kitItems = ref<MakerKitItem[]>([]);
const intention = ref('');
const firstTouch = ref('');
const rhythmNote = ref('');
const isRecoveryDay = ref(false);
const warmupRemaining = ref(WARMUP_SECONDS);
const cooldownRemaining = ref(COOLDOWN_SECONDS);
const cooldownSuggestionMinutes = ref<number | null>(null);

let phaseTimer: ReturnType<typeof setInterval> | null = null;
const stopPhaseTimer = () => {
  if (phaseTimer !== null) {
    clearInterval(phaseTimer);
    phaseTimer = null;
  }
};

const startCountdown = (targetRef: { value: number }, seconds: number) => {
  stopPhaseTimer();
  targetRef.value = seconds;
  if (typeof window === 'undefined') return;
  phaseTimer = setInterval(() => {
    if (targetRef.value > 0) targetRef.value -= 1;
    if (targetRef.value <= 0) stopPhaseTimer();
  }, 1000);
};

const hasIncompleteKit = computed(() => kitItems.value.some((item) => !item.ready));

/** Avança da checagem de kit para o aquecimento de 60 s (nunca bloqueia, mesmo com kit incompleto). */
function beginWarmup() {
  phase.value = 'warmup';
  startCountdown(warmupRemaining, WARMUP_SECONDS);
}

/** Abre o fluxo do Bloco Maker para uma tarefa (vai para `kit` se houver item pendente, senão `warmup`). */
export function openMakerBlock(
  targetTaskId: string,
  kit: MakerKitItem[] = [],
  defaultDuration: MakerDurationMin = 90,
  context?: MakerPeriodContext,
) {
  taskId.value = targetTaskId;
  durationMin.value = defaultDuration;
  kitItems.value = kit.map((item) => ({ ...item }));
  intention.value = '';
  firstTouch.value = '';
  rhythmNote.value = context?.rhythmNote ?? '';
  isRecoveryDay.value = Boolean(context?.recoveryDay);
  cooldownSuggestionMinutes.value = null;

  if (hasIncompleteKit.value) {
    phase.value = 'kit';
  } else {
    beginWarmup();
  }
}

/** Volta ao estado inicial (usado nos testes). */
export function resetMakerBlock() {
  stopPhaseTimer();
  phase.value = 'idle';
  taskId.value = '';
  kitItems.value = [];
  rhythmNote.value = '';
  isRecoveryDay.value = false;
  cooldownSuggestionMinutes.value = null;
}

export function useMakerBlock() {
  const { state, pendingMakerRecord, startMaker, addMakerInterruption, commitMaker, skip } =
    usePomodoro();
  const nextStep = useNextStep(taskId);

  /** Inicia efetivamente o Bloco Maker (pula o restante do aquecimento se ainda estiver contando). */
  function launchMaker() {
    stopPhaseTimer();
    if (!taskId.value) return false;
    const started = startMaker(taskId.value, durationMin.value, {
      intention: intention.value,
      firstTouch: firstTouch.value,
    });
    if (started) phase.value = 'running';
    return started;
  }

  /** Registra interrupção manual com motivo e sugere 25 min de cooldown sem forçar encerrar o bloco. */
  function logInterruption(reason: InterruptionReason, note?: string) {
    addMakerInterruption(reason, note, 'manual');
    cooldownSuggestionMinutes.value = INTERRUPTION_COOLDOWN_MIN;
  }

  function dismissCooldownSuggestion() {
    cooldownSuggestionMinutes.value = null;
  }

  /** Encerra o bloco após a sugestão de cooldown (opcional; o usuário escolhe se quer parar). */
  async function stopForCooldown() {
    cooldownSuggestionMinutes.value = null;
    stopPhaseTimer();
    phase.value = 'idle';
    await skip();
  }

  /** Inicia o esfriamento de 45 s quando o bloco termina por tempo. */
  function openCooldown() {
    phase.value = 'cooldown';
    startCountdown(cooldownRemaining, COOLDOWN_SECONDS);
  }

  /** Finaliza o esfriamento e envia o debrief junto com o registro da sessão. */
  async function finishCooldown(debrief: MakerDebrief | null = null) {
    stopPhaseTimer();
    await commitMaker(debrief);
    phase.value = 'done';
  }

  function cancelSetup() {
    stopPhaseTimer();
    phase.value = 'idle';
  }

  watch(
    pendingMakerRecord,
    (rec) => {
      if (rec && phase.value !== 'cooldown') openCooldown();
      // outro bloco começou e levou o registro: não há mais o que esfriar
      else if (!rec && phase.value === 'cooldown') cancelSetup();
    },
    { immediate: true },
  );

  watch(
    () => state.value.kind,
    (kind) => {
      if (state.value.status === 'idle' && !pendingMakerRecord.value && phase.value === 'running') {
        phase.value = 'idle';
      } else if (kind === 'maker' && state.value.status !== 'idle' && phase.value === 'idle') {
        phase.value = 'running';
      }
    },
  );

  return {
    phase,
    taskId,
    nextStep,
    durationMin,
    kitItems,
    hasIncompleteKit,
    intention,
    firstTouch,
    rhythmNote,
    isRecoveryDay,
    warmupRemaining,
    cooldownRemaining,
    cooldownSuggestionMinutes,
    openForTask: openMakerBlock,
    beginWarmup,
    launchMaker,
    logInterruption,
    dismissCooldownSuggestion,
    stopForCooldown,
    openCooldown,
    finishCooldown,
    cancelSetup,
  };
}
