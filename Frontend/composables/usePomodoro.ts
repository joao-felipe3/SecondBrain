// Pomodoro da guilda: um cronômetro único para o app (estado compartilhado), guardado no `localStorage` para
// sobreviver a recarregar a página. O tempo vem do relógio (`pomodoroMachine`), então a aba em segundo plano não
// desvia a conta. Cada sessão encerrada é registrada no servidor; se o servidor falhar, fica numa fila e é reenviada.
import { computed, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { useSettings } from '~/composables/useSettings';
import { useTaskStore } from '~/stores/task';
import { usePlayerStore } from '~/stores/player';
import { notifyUser } from '~/composables/ui/browserNotify';
import {
  playBreakEndSound,
  playFocusEndSound,
  playSprintEndSound,
} from '~/composables/audio/focusSounds';
import { getUserId } from '~/composables/utils/userId';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import {
  DEFAULT_POMODORO_CONFIG,
  finish,
  initialState,
  isFinished,
  pause as pauseState,
  remaining,
  resume as resumeState,
  start,
  type PomodoroConfig,
  type PomodoroKind,
  type PomodoroState,
  type SessionRecord,
  type SwitchReason,
} from '~/composables/utils/pomodoroMachine';

export const POMODORO_STATE_KEY = 'secondbrain:pomodoro:state';
export const POMODORO_QUEUE_KEY = 'secondbrain:pomodoro:queue';

const readJson = <T>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, value: unknown) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sem localStorage: só não sobrevive ao recarregar
  }
};

const state = ref<PomodoroState>(initialState());
const queue = ref<Array<{ userId: string; record: SessionRecord }>>([]);
const nowMs = ref(Date.now());
let timer: ReturnType<typeof setInterval> | null = null;
let loaded = false;

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetPomodoroState() {
  if (timer !== null) clearInterval(timer);
  timer = null;
  loaded = false;
  state.value = initialState();
  queue.value = [];
  nowMs.value = Date.now();
}

const saveState = () => writeJson(POMODORO_STATE_KEY, state.value);
const saveQueue = () => writeJson(POMODORO_QUEUE_KEY, queue.value);

export const formatClock = (totalSeconds: number): string => {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function usePomodoro() {
  const { post } = useApiFetch();
  const { effective } = useSettings();
  const taskStore = useTaskStore();

  const config = computed<PomodoroConfig>(() => ({
    ...DEFAULT_POMODORO_CONFIG,
    focusSeconds: effective.value.pomodoroFocusMin * 60,
    shortBreakSeconds: effective.value.pomodoroShortBreakMin * 60,
    longBreakSeconds: effective.value.pomodoroLongBreakMin * 60,
  }));

  const remainingSeconds = computed(() => remaining(state.value, nowMs.value));
  const display = computed(() => formatClock(remainingSeconds.value));
  const isIdle = computed(() => state.value.status === 'idle');
  const isRunning = computed(() => state.value.status === 'running');
  const isPaused = computed(() => state.value.status === 'paused');
  const isBreak = computed(
    () => state.value.kind === 'short-break' || state.value.kind === 'long-break',
  );
  /** 0 a 1: quanto da sessão já passou (para a ampulheta). */
  const progress = computed(() =>
    state.value.plannedSeconds ? 1 - remainingSeconds.value / state.value.plannedSeconds : 0,
  );

  // ---- registro das sessões ----
  async function flushQueue() {
    let sent = 0;
    try {
      while (queue.value.length) {
        const item = queue.value[0]!;
        try {
          await post(`/pomodoro/sessions/${item.userId}`, item.record);
          queue.value = queue.value.slice(1);
          saveQueue();
          sent += 1;
        } catch {
          return; // servidor fora do ar: tenta de novo na próxima vez
        }
      }
    } finally {
      // foco e sprint concluídos rendem XP no servidor: o herói e a ficha (HP, missões) se atualizam
      if (sent) {
        void usePlayerStore().refreshSoon();
        scheduleCharacterRefresh();
      }
    }
  }

  async function logSession(record: SessionRecord) {
    queue.value = [...queue.value, { userId: getUserId(), record }];
    saveQueue();
    await flushQueue();
  }

  // ---- ciclo de vida ----
  function setState(next: PomodoroState) {
    state.value = next;
    saveState();
    syncTimer();
  }

  function syncTimer() {
    if (state.value.status === 'running' && timer === null && typeof window !== 'undefined') {
      timer = setInterval(tick, 1000);
    } else if (state.value.status !== 'running' && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  /** Encerra a sessão atual, grava o registro e (foco completo) soma um pomodoro à tarefa. */
  async function end(completed: boolean, switchReason: SwitchReason | null = null, early = false) {
    const now = Date.now();
    const { record, next } = finish(state.value, now, completed, config.value, switchReason, early);
    nowMs.value = now;
    setState(next);
    if (!record) return;

    if (completed && record.kind === 'focus' && record.taskId) {
      void taskStore.incrementPomodoro(record.taskId);
    }
    await logSession(record);

    const silenced = effective.value.silenceNotifications;
    // o som segue as configurações: some com "silenciar" e com "habilitar som" desligado
    if (completed && effective.value.soundEnabled && !silenced) {
      if (record.kind === 'focus') playFocusEndSound();
      else if (record.kind === 'sprint') playSprintEndSound();
      else playBreakEndSound();
    }
    if (completed && record.kind === 'focus') {
      notifyUser({
        title: 'Pomodoro completo',
        body: 'Hora da pausa.',
        tag: 'pomodoro',
        silenced,
        fallbackType: 'success',
      });
    } else if (completed && (record.kind === 'short-break' || record.kind === 'long-break')) {
      notifyUser({
        title: 'Pausa terminada',
        body: 'Volte ao foco quando estiver pronto.',
        tag: 'pomodoro',
        silenced,
      });
    } else if (completed && record.kind === 'sprint') {
      notifyUser({
        title: 'Sprint de 2 minutos feito',
        body: 'Que tal um pomodoro inteiro?',
        tag: 'pomodoro',
        silenced,
        fallbackType: 'success',
      });
    }
  }

  /** Atualiza o relógio; se o tempo acabou, encerra como completa. */
  function tick() {
    nowMs.value = Date.now();
    if (isFinished(state.value, nowMs.value)) void end(true);
  }

  /** Lê o estado guardado (uma vez) e resolve uma sessão que terminou enquanto a página estava fechada. */
  function init() {
    if (!loaded) {
      loaded = true;
      state.value = { ...initialState(), ...readJson<Partial<PomodoroState>>(POMODORO_STATE_KEY, {}) };
      queue.value = readJson(POMODORO_QUEUE_KEY, []);
    }
    nowMs.value = Date.now();
    syncTimer();
    if (isFinished(state.value, nowMs.value)) void end(true);
    else void flushQueue();
  }

  function begin(kind: PomodoroKind, taskId: string | null) {
    const now = Date.now();
    nowMs.value = now;
    setState(start(state.value, now, kind, taskId, config.value));
  }

  /** Começa um foco de pomodoro inteiro. Se já há uma sessão, não faz nada (use `switchTask`). */
  function startFocus(taskId: string): boolean {
    if (!isIdle.value || !taskId) return false;
    begin('focus', taskId);
    return true;
  }

  /** "Começar em 2 minutos": um sprint curto na tarefa (não conta como pomodoro). */
  function startSprint(taskId: string): boolean {
    if (!isIdle.value || !taskId) return false;
    begin('sprint', taskId);
    return true;
  }

  /** Depois de uma pausa (ou de um sprint) a pessoa volta ao foco na mesma tarefa ou noutra. */
  function startBreakNow(kind: 'short-break' | 'long-break') {
    if (isIdle.value) begin(kind, null);
  }

  function pause() {
    setState(pauseState(state.value, Date.now()));
  }

  function resume() {
    const now = Date.now();
    nowMs.value = now;
    setState(resumeState(state.value, now));
  }

  /** Pula a pausa ou abandona o foco/sprint: registra o que passou como não completo. */
  async function skip() {
    await end(false);
  }

  /** Terminou a tarefa antes do tempo: o foco conta como completo, com o tempo real, e a pausa começa. */
  async function finishEarly() {
    if (state.value.kind !== 'focus' && state.value.kind !== 'sprint') return;
    await end(true, null, true);
  }

  /**
   * Trocar a tarefa em foco no meio de uma sessão: encerra a atual como não completa, com a razão, e começa outra
   * (item 19). Sem sessão em foco, só começa. Devolve se trocou.
   */
  async function switchTask(taskId: string, reason: SwitchReason): Promise<boolean> {
    if (!taskId) return false;
    if (state.value.status !== 'idle') {
      if (state.value.taskId === taskId && state.value.kind === 'focus') return false;
      await end(false, reason);
    }
    begin('focus', taskId);
    return true;
  }

  return {
    state,
    queue,
    config,
    remainingSeconds,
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
    startBreakNow,
    pause,
    resume,
    skip,
    finishEarly,
    switchTask,
    flushQueue,
  };
}
