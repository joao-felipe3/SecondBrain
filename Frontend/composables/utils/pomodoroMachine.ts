// Máquina de estados do Pomodoro, sem tela e sem timer: o tempo vem sempre do relógio (`now` em milissegundos), nunca
// de contagem de ticks. Assim a aba em segundo plano, o computador dormindo e o recarregar da página não desviam a conta.
export type PomodoroKind = 'focus' | 'short-break' | 'long-break' | 'sprint' | 'maker';
export type PomodoroStatus = 'idle' | 'running' | 'paused';
export type SwitchReason = 'real-urgency' | 'blocked' | 'energy-dropped' | 'external-interruption';

export interface MakerDebrief {
  progress?: string;
  nextStep?: string;
  blocker?: string;
  intrusions?: string[];
}

export interface MakerInterruption {
  at: string;
  reason: 'person' | 'notification' | 'urgency' | 'physical' | 'other';
  note?: string;
  source: 'manual' | 'os-guardian';
}

export interface PomodoroConfig {
  focusSeconds: number;
  shortBreakSeconds: number;
  longBreakSeconds: number;
  /** Quantos focos completos antes da pausa longa. */
  focusBeforeLongBreak: number;
  sprintSeconds: number;
}

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusSeconds: 25 * 60,
  shortBreakSeconds: 5 * 60,
  longBreakSeconds: 15 * 60,
  focusBeforeLongBreak: 4,
  sprintSeconds: 2 * 60,
};

export interface PomodoroState {
  status: PomodoroStatus;
  kind: PomodoroKind;
  taskId: string | null;
  /** Quando a sessão começou (ms), para o registro. */
  startedAt: number | null;
  plannedSeconds: number;
  /** Rodando: quando termina (ms). */
  endsAt: number | null;
  /** Pausada: segundos que faltavam. */
  remainingSeconds: number | null;
  /** Focos completos desde a última pausa longa. */
  focusDone: number;
}

/** O que gravar no servidor quando uma sessão termina. */
export interface SessionRecord {
  kind: PomodoroKind;
  taskId: string | null;
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  switchReason: SwitchReason | null;
  intention?: string | null;
  firstTouch?: string | null;
  debrief?: MakerDebrief | null;
  interruptions?: MakerInterruption[];
  startedAt: string;
  endedAt: string;
}

export const initialState = (): PomodoroState => ({
  status: 'idle',
  kind: 'focus',
  taskId: null,
  startedAt: null,
  plannedSeconds: 0,
  endsAt: null,
  remainingSeconds: null,
  focusDone: 0,
});

export const secondsFor = (kind: PomodoroKind, config: PomodoroConfig): number =>
  ({
    focus: config.focusSeconds,
    'short-break': config.shortBreakSeconds,
    'long-break': config.longBreakSeconds,
    sprint: config.sprintSeconds,
    maker: 60 * 60,
  })[kind];

/** Começa uma sessão (a anterior, se houver, deve ter sido encerrada antes). Mantém a contagem de focos do ciclo. */
export function start(
  state: PomodoroState,
  now: number,
  kind: PomodoroKind,
  taskId: string | null,
  config: PomodoroConfig,
  customPlannedSeconds?: number,
): PomodoroState {
  const planned = customPlannedSeconds ?? secondsFor(kind, config);
  return {
    status: 'running',
    kind,
    taskId,
    startedAt: now,
    plannedSeconds: planned,
    endsAt: now + planned * 1000,
    remainingSeconds: null,
    focusDone: state.focusDone,
  };
}

/** Segundos que faltam (arredondados para cima, então o relógio só mostra 0:00 quando acabou). */
export function remaining(state: PomodoroState, now: number): number {
  if (state.status === 'running' && state.endsAt !== null)
    return Math.max(0, Math.ceil((state.endsAt - now) / 1000));
  if (state.status === 'paused') return state.remainingSeconds ?? 0;
  return 0;
}

export const isFinished = (state: PomodoroState, now: number): boolean =>
  state.status === 'running' && remaining(state, now) <= 0;

export function pause(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== 'running') return state;
  return { ...state, status: 'paused', remainingSeconds: remaining(state, now), endsAt: null };
}

export function resume(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== 'paused') return state;
  return {
    ...state,
    status: 'running',
    endsAt: now + (state.remainingSeconds ?? 0) * 1000,
    remainingSeconds: null,
  };
}

/** Que pausa vem depois de um foco: a longa a cada `focusBeforeLongBreak` focos completos. */
export const breakAfterFocus = (focusDone: number, config: PomodoroConfig): PomodoroKind =>
  focusDone > 0 && focusDone % config.focusBeforeLongBreak === 0 ? 'long-break' : 'short-break';

/**
 * Encerra a sessão atual. `completed` = chegou ao fim do tempo previsto; senão foi pulada, parada ou trocada
 * (`switchReason` guarda por quê). `early` = a tarefa ficou pronta antes do fim: conta como completa, mas com o
 * tempo que de fato passou. Devolve o registro para o servidor e o estado seguinte: após um foco completo,
 * a pausa certa já rodando; após qualquer outra coisa, parado (e, depois de uma pausa, volta a pedir o foco).
 */
export function finish(
  state: PomodoroState,
  now: number,
  completed: boolean,
  config: PomodoroConfig,
  switchReason: SwitchReason | null = null,
  early = false,
): { record: SessionRecord | null; next: PomodoroState } {
  if (state.status === 'idle' || state.startedAt === null) return { record: null, next: state };

  const left = remaining(state, now);
  // o relógio pode ter sido olhado tarde (página fechada, celular dormindo): vale a hora em que o tempo acabou
  const at = completed && !early && state.endsAt !== null ? Math.min(now, state.endsAt) : now;
  const actual =
    completed && !early
      ? state.plannedSeconds
      : Math.max(0, Math.min(state.plannedSeconds, state.plannedSeconds - left));
  const record: SessionRecord = {
    kind: state.kind,
    taskId: state.taskId,
    plannedSeconds: state.plannedSeconds,
    actualSeconds: actual,
    completed,
    switchReason:
      state.kind === 'focus' || state.kind === 'sprint' || state.kind === 'maker' ? switchReason : null,
    startedAt: new Date(state.startedAt).toISOString(),
    endedAt: new Date(at).toISOString(),
  };

  const idle = { ...initialState(), focusDone: state.focusDone };
  if (state.kind === 'focus' && completed) {
    const focusDone = state.focusDone + 1;
    const breakKind = breakAfterFocus(focusDone, config);
    return {
      record,
      next: { ...start({ ...idle, focusDone }, at, breakKind, null, config), focusDone },
    };
  }
  // pausa longa terminada: o ciclo recomeça
  if (state.kind === 'long-break' && completed) return { record, next: { ...idle, focusDone: 0 } };
  return { record, next: idle };
}
