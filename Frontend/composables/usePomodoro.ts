// Pomodoro da guilda: um cronômetro único para o app (estado compartilhado), guardado no `localStorage` para
// sobreviver a recarregar a página. O tempo vem do relógio (`pomodoroMachine`), então a aba em segundo plano não
// desvia a conta. Cada sessão encerrada é registrada no servidor; se o servidor falhar, fica numa fila e é reenviada.
import { computed, ref } from 'vue';
import { getActivePinia } from 'pinia';
import { useApiFetch } from '~/composables/useApiFetch';
import { apiErrorMessage, toApiError } from '~/composables/api/http';
import { notify } from '~/composables/ui/useNotice';
import { useBrainDump } from '~/composables/useBrainDump';
import { useSettings } from '~/composables/useSettings';
import { useTaskStore } from '~/stores/task';
import { usePlayerStore } from '~/stores/player';
import { notifyUser } from '~/composables/ui/browserNotify';
import { ending, toldByServer } from '~/composables/live/runningSession';
import {
  playBreakEndSound,
  playFocusEndSound,
  playSprintEndSound,
} from '~/composables/audio/focusSounds';
import { playHourglassFlipSound } from '~/composables/audio/calendarSounds';
import { vibrate } from '~/composables/ui/useHaptics';
import { offerQualityFor, skipQualityOf } from '~/composables/useSessionQuality';
import { getUserId } from '~/composables/utils/userId';
import { useCombatSocket } from '~/composables/useCombatSocket';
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
  type MakerDebrief,
  type MakerInterruption,
  type PomodoroConfig,
  type PomodoroKind,
  type PomodoroState,
  type SessionRecord,
  type SwitchReason,
} from '~/composables/utils/pomodoroMachine';

export const POMODORO_STATE_KEY = 'secondbrain:pomodoro:state';
export const POMODORO_QUEUE_KEY = 'secondbrain:pomodoro:queue';
/** O Bloco Maker em curso (intenção, interrupções) e o que terminou e ainda espera o esfriamento. */
export const POMODORO_MAKER_KEY = 'secondbrain:pomodoro:maker';
/** Sessões que o servidor recusou: saem da fila, mas ficam guardadas aqui (as 20 últimas). */
export const POMODORO_REJECTED_KEY = 'secondbrain:pomodoro:rejected';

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
/** `waited`: o servidor não respondeu, e a sessão ficou à espera da conexão. */
const queue = ref<Array<{ userId: string; record: SessionRecord; waited?: boolean }>>([]);
const pendingMakerRecord = ref<SessionRecord | null>(null);
let makerResumeAtMs = 0;
/** Desde quando o combate está interrompido com o relógio andando. */
let brokenSinceMs = 0;
interface MakerMeta {
  intention: string | null;
  firstTouch: string | null;
  interruptions: MakerInterruption[];
}
const emptyMeta = (): MakerMeta => ({ intention: null, firstTouch: null, interruptions: [] });
const makerMeta = ref<MakerMeta>(emptyMeta());
const inSessionIntrusions = ref<string[]>([]);
const deepWorkToday = ref<{
  minutesToday: number;
  targetMinutes: number;
  reachedFourHours: boolean;
}>({ minutesToday: 0, targetMinutes: 240, reachedFourHours: false });
const nowMs = ref(Date.now());
let timer: ReturnType<typeof setInterval> | null = null;
let loaded = false;
let sendingQueue: Promise<void> | null = null;

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetPomodoroState() {
  if (timer !== null) clearInterval(timer);
  timer = null;
  loaded = false;
  sendingQueue = null;
  state.value = initialState();
  queue.value = [];
  pendingMakerRecord.value = null;
  makerMeta.value = emptyMeta();
  nowMs.value = Date.now();
}

const saveState = () => writeJson(POMODORO_STATE_KEY, state.value);
const saveQueue = () => writeJson(POMODORO_QUEUE_KEY, queue.value);
const saveMaker = () =>
  writeJson(POMODORO_MAKER_KEY, { meta: makerMeta.value, pending: pendingMakerRecord.value });

export const formatClock = (totalSeconds: number): string => {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const BREAK_OVER = { title: 'Pausa terminada', body: 'Volte ao foco quando estiver pronto.' };
/** Os mesmos textos do aviso com o app fechado (`Backend/src/closed-app-notices/running-session.util.ts`). */
const END_TEXTS: Record<PomodoroKind, { title: string; body: string }> = {
  focus: { title: 'Pomodoro completo', body: 'Hora da pausa.' },
  sprint: { title: 'Sprint feito', body: 'Que tal um pomodoro inteiro?' },
  maker: { title: 'Bloco Maker concluído', body: 'Hora do esfriamento de 45 s.' },
  'short-break': BREAK_OVER,
  'long-break': BREAK_OVER,
};

const COMBAT_TICK_MS = 15_000;
const AUTO_RESUME_MS = 5000;
let lastCombatTickMs = 0;

const isFocusKind = (kind: PomodoroKind | null | undefined) =>
  kind === 'focus' || kind === 'maker' || kind === 'sprint';

export function usePomodoro() {
  const { get, post } = useApiFetch();
  const { effective } = useSettings();
  const combat = getActivePinia() ? useCombatSocket() : null;
  const taskStore = useTaskStore();
  const brainDump = useBrainDump();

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
  /** Envia as sessões guardadas. Chamadas juntas dividem o mesmo envio: nenhuma sessão vai duas vezes. */
  function flushQueue(): Promise<void> {
    sendingQueue ??= sendQueue().finally(() => {
      sendingQueue = null;
    });
    return sendingQueue;
  }

  async function sendQueue() {
    let sent = 0;
    try {
      while (queue.value.length) {
        const item = queue.value[0]!;
        try {
          offerQualityFor(await post(`/pomodoro/sessions/${item.userId}`, item.record), item.record);
          sent += 1;
        } catch (error) {
          // 400 e 422: o servidor nunca vai aceitar este registro. O resto (rede, 5xx...) fica para a próxima vez
          const { status } = toApiError(error);
          if (status !== 400 && status !== 422) {
            item.waited = true;
            saveQueue();
            return;
          }
          // outro envio ao mesmo tempo pode já ter tirado o item
          if (!queue.value.includes(item)) continue;
          writeJson(
            POMODORO_REJECTED_KEY,
            [...readJson<unknown[]>(POMODORO_REJECTED_KEY, []), item].slice(-20),
          );
          notify(`Uma sessão não foi registrada: ${apiErrorMessage(error)}`, 'error');
        }
        // por identidade: dois envios ao mesmo tempo não podem tirar o item seguinte
        queue.value = queue.value.filter((other) => other !== item);
        saveQueue();
      }
    } finally {
      // foco e sprint concluídos rendem XP no servidor: o herói e a ficha (HP, missões) se atualizam
      if (sent) {
        void usePlayerStore().refreshSoon();
        scheduleCharacterRefresh();
        void refreshDeepWorkToday();
      }
    }
  }

  async function refreshDeepWorkToday() {
    try {
      const tz = new Date().getTimezoneOffset();
      const res = await get<{
        minutesToday?: number;
        targetMinutes?: number;
        reachedFourHours?: boolean;
      }>(`/pomodoro/${getUserId()}/deep-work-today?tzOffsetMinutes=${tz}`);
      if (res && typeof res.minutesToday === 'number') {
        deepWorkToday.value = {
          minutesToday: res.minutesToday,
          targetMinutes: res.targetMinutes ?? 240,
          reachedFourHours: Boolean(res.reachedFourHours),
        };
      }
    } catch {
      // Sem rede ou em testes legados sem mock desse endpoint: mantém placar atual sem erro.
    }
  }

  async function validateSessionStart(
    kind: PomodoroKind,
    taskId?: string | null,
    successCriteria?: string,
  ): Promise<{ allowed: boolean; error?: string }> {
    try {
      await post(`/pomodoro/sessions/${getUserId()}/start`, {
        kind,
        ...(taskId ? { taskId } : {}),
        ...(successCriteria?.trim() ? { successCriteria: successCriteria.trim() } : {}),
      });
      return { allowed: true };
    } catch (error) {
      const { status } = toApiError(error);
      if (status === 400) {
        return { allowed: false, error: apiErrorMessage(error) };
      }
      return { allowed: true };
    }
  }

  function addSessionIntrusion(text: string) {
    const clean = text.trim().slice(0, 140);
    if (!clean) return;
    inSessionIntrusions.value = [...inSessionIntrusions.value, clean].slice(-10);
    void brainDump.capture(clean, 'focus-intrusion');
  }

  function clearSessionIntrusions() {
    inSessionIntrusions.value = [];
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

  /** Uma sessão chegou ao fim: som, vibração e aviso. */
  function tellEnd(kind: PomodoroKind, early: boolean, endsAt: number | null) {
    const { silenceNotifications: silenced, soundEnabled } = effective.value;
    if (silenced) return;
    const now = Date.now();
    const ranOut = !early && endsAt !== null;
    const told = ranOut ? toldByServer(endsAt, now) : 'no';
    const { title, body } = END_TEXTS[kind];
    const fallbackType = isFocusKind(kind) ? 'success' : 'info';
    if (told === 'before') {
      notify(`${title}: ${body}`, fallbackType);
      return;
    }
    // quem termina antes da hora está com o celular na mão, e concluir a missão já vibra
    if (!early && isFocusKind(kind)) vibrate('bell');
    if (soundEnabled) {
      if (kind === 'focus' || kind === 'maker') playFocusEndSound();
      else if (kind === 'sprint') playSprintEndSound();
      else playBreakEndSound();
    }
    if (told === 'now') {
      notify(`${title}: ${body}`, fallbackType);
      return;
    }
    const channel = notifyUser({ title, body, tag: 'pomodoro', fallbackType });
    const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
    if (ranOut) ending.value = { kind, at: now, seen: isVisible || channel === 'browser' };
  }

  /** Encerra a sessão atual, grava o registro e (foco completo) soma um pomodoro à tarefa. */
  async function end(
    completed: boolean,
    switchReason: SwitchReason | null = null,
    early = false,
    debrief: MakerDebrief | null = null,
  ) {
    const now = Date.now();
    const { endsAt } = state.value;
    const endingFocus = isFocusKind(state.value.kind) && state.value.status !== 'idle';
    const { record: ended, next } = finish(
      state.value,
      now,
      completed,
      config.value,
      switchReason,
      early,
    );
    const record = ended && debrief ? { ...ended, debrief } : ended;
    nowMs.value = now;
    setState(next);
    // o fim do relógio só encerra o combate; quem derrota o inimigo é a tarefa concluída (no servidor)
    if (combat && endingFocus) void combat.syncFocusEvent('combat:finish');
    if (!record) return;

    if (completed && record.kind === 'focus' && record.taskId) {
      void taskStore.incrementPomodoro(record.taskId);
    }

    if (record.kind === 'maker') {
      const enriched: SessionRecord = {
        ...record,
        intention: makerMeta.value.intention,
        firstTouch: makerMeta.value.firstTouch,
        interruptions: [...makerMeta.value.interruptions],
      };
      makerMeta.value = emptyMeta();
      // guardado antes de tudo: a página pode fechar sem o esfriamento, e o bloco não pode sumir
      if (completed) pendingMakerRecord.value = enriched;
      saveMaker();
      if (completed && record.taskId) {
        const units = Math.max(1, Math.round(record.actualSeconds / config.value.focusSeconds));
        for (let i = 0; i < units; i += 1) void taskStore.incrementPomodoro(record.taskId);
      }
      if (completed) tellEnd('maker', early, endsAt);
      else await logSession(enriched);
      return;
    }

    // o som do fim não espera a rede
    const logged = logSession(record);
    // a pausa também já passou, com a página fechada ou o celular dormindo: só o último fim avisa
    if (isFinished(next, now)) void end(true);
    else if (completed) tellEnd(record.kind, early, endsAt);
    await logged;
  }

  /** O Guardião quebrou o combate no servidor e o relógio seguiu: o combate volta sozinho, como no Bloco Maker. */
  function resumeAfterGuardian() {
    const broken =
      combat?.store?.state === 'INTERRUPTED' &&
      makerResumeAtMs === 0 &&
      state.value.status === 'running' &&
      isFocusKind(state.value.kind);
    if (!broken) {
      brokenSinceMs = 0;
    } else if (!brokenSinceMs) {
      brokenSinceMs = nowMs.value;
    } else if (nowMs.value - brokenSinceMs >= AUTO_RESUME_MS) {
      brokenSinceMs = 0;
      void combat.syncFocusEvent('combat:resume');
    }
  }

  /** Atualiza o relógio; se o tempo acabou, encerra como completa. */
  function tick() {
    nowMs.value = Date.now();
    // por tempo decorrido, não pelo segundo do relógio: com a aba escondida o navegador pula segundos
    if (
      combat &&
      makerResumeAtMs > 0 &&
      state.value.status === 'running' &&
      state.value.kind === 'maker' &&
      nowMs.value >= makerResumeAtMs
    ) {
      makerResumeAtMs = 0;
      void combat.syncFocusEvent('combat:resume');
    }
    resumeAfterGuardian();
    if (
      combat &&
      state.value.status === 'running' &&
      isFocusKind(state.value.kind) &&
      nowMs.value - lastCombatTickMs >= COMBAT_TICK_MS
    ) {
      lastCombatTickMs = nowMs.value;
      void combat.syncFocusEvent('combat:tick');
    }
    if (isFinished(state.value, nowMs.value)) void end(true);
  }

  /** Lê o estado guardado (uma vez) e resolve uma sessão que terminou enquanto a página estava fechada. */
  function init() {
    if (!loaded) {
      loaded = true;
      state.value = { ...initialState(), ...readJson<Partial<PomodoroState>>(POMODORO_STATE_KEY, {}) };
      queue.value = readJson(POMODORO_QUEUE_KEY, []);
      const maker = readJson<{ meta?: MakerMeta; pending?: SessionRecord | null }>(
        POMODORO_MAKER_KEY,
        {},
      );
      makerMeta.value = { ...emptyMeta(), ...maker.meta };
      pendingMakerRecord.value = maker.pending ?? null;
    }
    nowMs.value = Date.now();
    syncTimer();
    if (isFinished(state.value, nowMs.value)) void end(true);
    else void flushQueue();
  }

  function begin(kind: PomodoroKind, taskId: string | null, customPlannedSeconds?: number) {
    const now = Date.now();
    nowMs.value = now;
    makerResumeAtMs = 0;
    setState(start(state.value, now, kind, taskId, config.value, customPlannedSeconds));
    if (isFocusKind(kind)) playHourglassFlipSound();
    if (combat && taskId && (kind === 'focus' || kind === 'maker' || kind === 'sprint')) {
      lastCombatTickMs = now;
      void combat.syncFocusEvent('combat:start', { taskId, focusKind: kind });
    }
  }

  /** Começa um foco de pomodoro inteiro. Se já há uma sessão, não faz nada (use `switchTask`). */
  function startFocus(taskId: string): boolean {
    if (!isIdle.value || !taskId) return false;
    begin('focus', taskId);
    return true;
  }

  /** Começa um Bloco Maker (60, 90 ou 120 min) ligado a uma tarefa. Uma pausa em curso termina aqui. */
  function startMaker(
    taskId: string,
    durationMinutes: 60 | 90 | 120,
    meta: { intention?: string | null; firstTouch?: string | null } = {},
  ): boolean {
    if (!taskId) return false;
    if (!isIdle.value && isBreak.value) void end(false);
    if (!isIdle.value) return false;
    // o bloco anterior ficou sem o esfriamento: vai para o servidor como está
    if (pendingMakerRecord.value) void commitMaker();
    makerMeta.value = {
      intention: meta.intention?.trim() || null,
      firstTouch: meta.firstTouch?.trim() || null,
      interruptions: [],
    };
    saveMaker();
    begin('maker', taskId, durationMinutes * 60);
    return true;
  }

  /** Registra uma interrupção durante um Bloco Maker em andamento. */
  function addMakerInterruption(
    reason: MakerInterruption['reason'],
    note?: string,
    source: MakerInterruption['source'] = 'manual',
  ) {
    if (state.value.kind !== 'maker' || isIdle.value) return;
    makerMeta.value.interruptions.push({
      at: new Date().toISOString(),
      reason,
      ...(note?.trim() ? { note: note.trim().slice(0, 140) } : {}),
      source,
    });
    saveMaker();
    if (combat) {
      makerResumeAtMs = Date.now() + AUTO_RESUME_MS;
      void combat.syncFocusEvent('combat:interrupt', { reason });
    }
  }

  /** Finaliza o Bloco Maker após o esfriamento, anexando o debrief e enviando pela fila. */
  async function commitMaker(debrief: MakerDebrief | null = null) {
    const pending = pendingMakerRecord.value;
    if (!pending) return;
    pendingMakerRecord.value = null;
    // entra na fila (guardada) antes de sair daqui
    const logged = logSession({ ...pending, ...(debrief ? { debrief } : {}) });
    saveMaker();
    await logged;
  }

  /** "Começar em 2 ou 5 minutos": um sprint curto na tarefa (não conta como pomodoro). */
  function startSprint(taskId: string, durationSeconds = 120): boolean {
    if (!isIdle.value || !taskId) return false;
    begin('sprint', taskId, durationSeconds !== 120 ? durationSeconds : undefined);
    return true;
  }

  /** Depois de uma pausa (ou de um sprint) a pessoa volta ao foco na mesma tarefa ou noutra. */
  function startBreakNow(kind: 'short-break' | 'long-break') {
    if (isIdle.value) begin(kind, null);
  }

  /** "Mais 10 min" no aviso do fim da pausa. */
  function extendBreak(seconds: number) {
    if (isIdle.value) begin('short-break', null, seconds);
  }

  function pause() {
    setState(pauseState(state.value, Date.now()));
    if (combat && isFocusKind(state.value.kind)) {
      void combat.syncFocusEvent('combat:interrupt', { reason: 'pause' });
    }
  }

  function resume() {
    const now = Date.now();
    nowMs.value = now;
    setState(resumeState(state.value, now));
    if (combat && isFocusKind(state.value.kind)) {
      void combat.syncFocusEvent('combat:resume');
    }
  }

  /** Pula a pausa ou abandona o foco/sprint: registra o que passou como não completo. */
  async function skip() {
    await end(false);
  }

  /** Encerra o foco com o que a pessoa escreveu. `false`: o relógio já tinha terminado, e não há onde guardar. */
  async function stopWithDebrief(debrief: MakerDebrief | null): Promise<boolean> {
    if (isIdle.value || !isFocusKind(state.value.kind)) return false;
    await end(false, null, false, debrief);
    return true;
  }

  /** Terminou a tarefa antes do tempo: o foco conta como completo, com o tempo real, e a pausa começa. */
  async function finishEarly() {
    if (state.value.kind !== 'focus' && state.value.kind !== 'sprint' && state.value.kind !== 'maker') {
      return;
    }
    const { taskId } = state.value;
    const ending = end(true, null, true);
    if (taskId) skipQualityOf(taskId);
    await ending;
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
    pendingMakerRecord,
    makerMeta,
    inSessionIntrusions,
    deepWorkToday,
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
    startMaker,
    addMakerInterruption,
    commitMaker,
    startSprint,
    startBreakNow,
    extendBreak,
    pause,
    resume,
    skip,
    stopWithDebrief,
    finishEarly,
    switchTask,
    flushQueue,
    refreshDeepWorkToday,
    validateSessionStart,
    addSessionIntrusion,
    clearSessionIntrusions,
  };
}
