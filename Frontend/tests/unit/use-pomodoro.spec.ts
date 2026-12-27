import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  POMODORO_QUEUE_KEY,
  POMODORO_REJECTED_KEY,
  POMODORO_STATE_KEY,
  formatClock,
  resetPomodoroState,
  usePomodoro,
} from '~/composables/usePomodoro';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import {
  initialState,
  start,
  DEFAULT_POMODORO_CONFIG as CFG,
} from '~/composables/utils/pomodoroMachine';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';
import { ApiError } from '~/composables/api/http';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
// o combate é testado em combat-socket.spec; aqui só importa o que o Pomodoro manda para ele
const combat = vi.hoisted(() => ({
  store: { state: 'IDLE' },
  connect: vi.fn(),
  refreshState: vi.fn(async () => null),
  syncFocusEvent: vi.fn(async () => undefined),
  triggerChecklistCriticalStrike: vi.fn(async () => undefined),
}));
vi.mock('~/composables/useCombatSocket', () => ({ useCombatSocket: () => combat }));

const sounds = vi.hoisted(() => ({
  focus: vi.fn(),
  break: vi.fn(),
  sprint: vi.fn(),
}));
vi.mock('~/composables/audio/focusSounds', () => ({
  playFocusEndSound: sounds.focus,
  playBreakEndSound: sounds.break,
  playSprintEndSound: sounds.sprint,
}));

const extras = vi.hoisted(() => ({ hourglass: vi.fn(), vibrate: vi.fn() }));
vi.mock('~/composables/audio/calendarSounds', () => ({ playHourglassFlipSound: extras.hourglass }));
vi.mock('~/composables/ui/useHaptics', () => ({ vibrate: extras.vibrate }));

const T0 = new Date('2026-12-03T12:00:00.000Z').getTime();
const notices = () => useNotices().notices.value.map((n) => n.text);
const sessions = () => http.post.mock.calls.map(([, body]) => body);
let increment: ReturnType<typeof vi.fn>;

const advance = async (ms: number) => {
  vi.setSystemTime(Date.now() + ms);
  await vi.advanceTimersByTimeAsync(0);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  setActivePinia(createPinia());
  increment = vi.fn().mockResolvedValue({});
  useTaskStore().incrementPomodoro = increment as any;
  resetPomodoroState();
  resetSettingsState();
  window.localStorage.clear();
  http.post.mockReset().mockResolvedValue({});
  combat.syncFocusEvent.mockClear();
  combat.store.state = 'IDLE';
  clearNotices();
  Object.values(sounds).forEach((fn) => fn.mockReset());
});
afterEach(() => {
  resetPomodoroState();
  vi.useRealTimers();
});

describe('formatClock', () => {
  it('mostra minutos e segundos com zero à esquerda nos segundos', () => {
    expect(formatClock(1500)).toBe('25:00');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-5)).toBe('0:00');
  });
});

describe('usePomodoro: foco', () => {
  it('começar um foco deixa o relógio em 25:00 e guarda o estado', () => {
    const p = usePomodoro();
    expect(p.isIdle.value).toBe(true);
    expect(p.startFocus('t1')).toBe(true);
    expect(p.isRunning.value).toBe(true);
    expect(p.display.value).toBe('25:00');
    expect(JSON.parse(window.localStorage.getItem(POMODORO_STATE_KEY)!)).toMatchObject({
      status: 'running',
      kind: 'focus',
      taskId: 't1',
    });
  });

  it('não começa outro foco por cima, nem sem tarefa', () => {
    const p = usePomodoro();
    expect(p.startFocus('')).toBe(false);
    expect(p.startSprint('')).toBe(false);
    p.startFocus('t1');
    expect(p.startFocus('t2')).toBe(false);
    expect(p.startSprint('t2')).toBe(false);
    expect(p.state.value.taskId).toBe('t1');
  });

  it('o relógio anda sozinho a cada segundo e é calculado pela hora, não pelos toques', async () => {
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(5000);
    expect(p.display.value).toBe('24:55');
    // a aba dormiu: 10 minutos passam de uma vez
    await advance(10 * 60 * 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(p.display.value).toBe('14:54');
  });

  it('leva o foco ao combate: começa, bate a cada 15 s, pausa, retoma e encerra', async () => {
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(31_000);
    p.pause();
    p.resume();
    await vi.advanceTimersByTimeAsync(25 * 60 * 1000);

    const events = combat.syncFocusEvent.mock.calls.map((call: unknown[]) => call[0]);
    expect(events.slice(0, 5)).toEqual([
      'combat:start',
      'combat:tick',
      'combat:tick',
      'combat:interrupt',
      'combat:resume',
    ]);
    expect(events.at(-1)).toBe('combat:finish');
    expect(combat.syncFocusEvent).toHaveBeenCalledWith('combat:interrupt', { reason: 'pause' });
  });

  it('quando o Guardião quebra o combate, ele volta sozinho uma vez; numa pausa, não', async () => {
    const resumes = () =>
      combat.syncFocusEvent.mock.calls.filter((call: unknown[]) => call[0] === 'combat:resume').length;
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(resumes()).toBe(0);
    combat.store.state = 'INTERRUPTED';
    await vi.advanceTimersByTimeAsync(4000);
    expect(resumes()).toBe(0);
    await vi.advanceTimersByTimeAsync(2000);
    expect(resumes()).toBe(1);
    combat.store.state = 'CHARGING';
    await vi.advanceTimersByTimeAsync(20_000);
    expect(resumes()).toBe(1);

    p.pause();
    combat.store.state = 'INTERRUPTED';
    await vi.advanceTimersByTimeAsync(20_000);
    expect(resumes()).toBe(1);
  });

  it('ao chegar a zero, completa: registra a sessão, soma um pomodoro, avisa e já começa a pausa', async () => {
    window.localStorage.setItem('userId', 'ana');
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(25 * 60 * 1000);

    expect(sessions()).toHaveLength(1);
    expect(http.post.mock.calls[0]![0]).toBe('/pomodoro/sessions/ana');
    expect(sessions()[0]).toMatchObject({
      kind: 'focus',
      taskId: 't1',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      switchReason: null,
    });
    expect(increment).toHaveBeenCalledWith('t1');
    expect(notices()).toEqual(['Pomodoro completo: Hora da pausa.']);
    expect(p.state.value).toMatchObject({ kind: 'short-break', status: 'running', focusDone: 1 });
    expect(p.display.value).toBe('5:00');
  });

  it('a pausa terminada avisa e deixa parado; depois de um ciclo de 4 focos vem a pausa longa', async () => {
    const p = usePomodoro();
    const setSpy = vi.spyOn(globalThis, 'setInterval');
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    window.localStorage.setItem(
      POMODORO_STATE_KEY,
      JSON.stringify({ ...start(initialState(), Date.now(), 'focus', 't1', CFG), focusDone: 3 }),
    );
    p.init();
    await vi.advanceTimersByTimeAsync(25 * 60 * 1000);
    expect(p.state.value).toMatchObject({ kind: 'long-break', plannedSeconds: 900, focusDone: 4 });

    clearNotices();
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    expect(p.isIdle.value).toBe(true);
    expect(p.state.value.focusDone).toBe(0);
    expect(notices()).toEqual(['Pausa terminada: Volte ao foco quando estiver pronto.']);
    expect(increment).toHaveBeenCalledTimes(1); // só o foco soma pomodoro
    // um único intervalo para o ciclo todo, e ele é limpo quando o relógio para
    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('as durações vêm das configurações', () => {
    const settings = useSettings();
    settings.settings.value = { pomodoroFocusMin: 50, pomodoroShortBreakMin: 10 } as any;
    const p = usePomodoro();
    p.startFocus('t1');
    expect(p.display.value).toBe('50:00');
    expect(p.config.value.shortBreakSeconds).toBe(600);
  });

  it('pausar para o relógio e retomar continua de onde parou', async () => {
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(60_000);
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    p.pause();
    expect(p.isPaused.value).toBe(true);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    await advance(20 * 60 * 1000);
    expect(p.display.value).toBe('24:00');
    p.resume();
    await vi.advanceTimersByTimeAsync(1000);
    expect(p.display.value).toBe('23:59');
  });

  it('pular um foco registra o que passou como não completo, sem pomodoro e sem pausa', async () => {
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    await p.skip();
    expect(sessions()[0]).toMatchObject({ kind: 'focus', actualSeconds: 600, completed: false });
    expect(increment).not.toHaveBeenCalled();
    expect(p.isIdle.value).toBe(true);
    expect(p.progress.value).toBe(0);
  });

  it('a ampulheta acompanha o progresso de 0 a 1', async () => {
    const p = usePomodoro();
    expect(p.progress.value).toBe(0);
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(750_000);
    expect(p.progress.value).toBeCloseTo(0.5, 2);
  });
});

describe('usePomodoro: retorno ao começar e ao terminar', () => {
  beforeEach(() => Object.values(extras).forEach((fn) => fn.mockReset()));

  it('a ampulheta vira ao começar um foco, um sprint e um Bloco Maker, mas não numa pausa', async () => {
    const p = usePomodoro();
    p.startBreakNow('short-break');
    expect(extras.hourglass).not.toHaveBeenCalled();
    await p.skip();
    p.startFocus('t1');
    await p.skip();
    p.startSprint('t1');
    await p.skip();
    p.startMaker('t1', 60);
    expect(extras.hourglass).toHaveBeenCalledTimes(3);
  });

  it('o celular vibra quando o tempo do foco acaba, e não quando a pessoa para ou termina antes', async () => {
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(60_000);
    await p.skip();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(60_000);
    await p.finishEarly();
    expect(extras.vibrate).not.toHaveBeenCalled();
    if (!p.isIdle.value) await p.skip();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(CFG.focusSeconds * 1000 + 1000);
    expect(extras.vibrate).toHaveBeenCalledTimes(1);
    expect(extras.vibrate).toHaveBeenCalledWith('bell');
  });
});

describe('usePomodoro: recarregar a página', () => {
  const save = (state: object) => window.localStorage.setItem(POMODORO_STATE_KEY, JSON.stringify(state));

  it('continua uma sessão que ainda não acabou', () => {
    save(start(initialState(), Date.now() - 10 * 60 * 1000, 'focus', 't1', CFG));
    const p = usePomodoro();
    p.init();
    expect(p.isRunning.value).toBe(true);
    expect(p.display.value).toBe('15:00');
    expect(sessions()).toEqual([]);
  });

  it('uma sessão que acabou com a página fechada é completada e registrada ao abrir', async () => {
    save(start(initialState(), Date.now() - 40 * 60 * 1000, 'focus', 't1', CFG));
    const p = usePomodoro();
    p.init();
    await vi.advanceTimersByTimeAsync(0);
    expect(sessions()[0]).toMatchObject({ kind: 'focus', completed: true, actualSeconds: 1500 });
    expect(increment).toHaveBeenCalledWith('t1');
  });

  it('sem nada guardado, ou com lixo guardado, começa parado', () => {
    window.localStorage.setItem(POMODORO_STATE_KEY, '{lixo');
    const p = usePomodoro();
    p.init();
    expect(p.isIdle.value).toBe(true);
  });

  it('ler o estado guardado acontece uma vez só', () => {
    const p = usePomodoro();
    p.init();
    p.startFocus('t1');
    save(initialState()); // alguém mexeu no armazenamento
    p.init();
    expect(p.isRunning.value).toBe(true);
  });
});

describe('usePomodoro: sessões que não chegam ao servidor', () => {
  it('se o servidor falha, a sessão fica numa fila guardada e é reenviada na vez seguinte, em ordem', async () => {
    http.post.mockRejectedValue(new Error('fora do ar'));
    const p = usePomodoro();
    p.startFocus('t1');
    await p.skip();
    expect(p.queue.value).toHaveLength(1);
    expect(JSON.parse(window.localStorage.getItem(POMODORO_QUEUE_KEY)!)).toHaveLength(1);

    p.startFocus('t2');
    await p.skip();
    expect(p.queue.value).toHaveLength(2);

    http.post.mockReset().mockResolvedValue({});
    combat.syncFocusEvent.mockClear();
    await p.flushQueue();
    expect(sessions().map((s) => s.taskId)).toEqual(['t1', 't2']);
    expect(p.queue.value).toEqual([]);
    expect(JSON.parse(window.localStorage.getItem(POMODORO_QUEUE_KEY)!)).toEqual([]);
  });

  it('ao abrir a página, reenvia o que ficou na fila', async () => {
    window.localStorage.setItem(
      POMODORO_QUEUE_KEY,
      JSON.stringify([{ userId: 'ana', record: { kind: 'focus', taskId: 'old' } }]),
    );
    const p = usePomodoro();
    p.init();
    await vi.advanceTimersByTimeAsync(0);
    expect(http.post).toHaveBeenCalledWith('/pomodoro/sessions/ana', { kind: 'focus', taskId: 'old' });
    expect(p.queue.value).toEqual([]);
  });

  it('sessão recusada pelo servidor sai da fila, fica guardada e não segura as seguintes', async () => {
    const p = usePomodoro();
    const refused = new ApiError('x', 400, null, false, 'Uma sessão de foco precisa de uma tarefa.');
    http.post.mockRejectedValueOnce(refused).mockResolvedValue({});
    p.queue.value = [
      { userId: 'u', record: { taskId: null } as any },
      { userId: 'u', record: { taskId: 'b' } as any },
    ];
    await p.flushQueue();
    expect(sessions().map((s) => s.taskId)).toEqual([null, 'b']);
    expect(p.queue.value).toEqual([]);
    expect(JSON.parse(window.localStorage.getItem(POMODORO_REJECTED_KEY)!)).toHaveLength(1);
    expect(notices()).toEqual([
      'Uma sessão não foi registrada: Uma sessão de foco precisa de uma tarefa.',
    ]);
  });

  it('erro passageiro do servidor mantém a sessão na fila', async () => {
    const p = usePomodoro();
    for (const status of [0, 401, 404, 429, 503]) {
      http.post.mockReset().mockRejectedValue(new ApiError('x', status));
      p.queue.value = [{ userId: 'u', record: { taskId: 'a' } as any }];
      await p.flushQueue();
      expect(p.queue.value).toHaveLength(1);
    }
    expect(window.localStorage.getItem(POMODORO_REJECTED_KEY)).toBeNull();
    expect(notices()).toEqual([]);
  });

  it('dois envios ao mesmo tempo não descartam a sessão seguinte', async () => {
    const p = usePomodoro();
    const refused = new ApiError('x', 400);
    http.post.mockImplementation(async (_path: string, record: { taskId: string }) => {
      if (record.taskId === 'ruim') throw refused;
      return {};
    });
    p.queue.value = [
      { userId: 'u', record: { taskId: 'ruim' } as any },
      { userId: 'u', record: { taskId: 'boa' } as any },
    ];
    await Promise.all([p.flushQueue(), p.flushQueue()]);
    expect(sessions().map((s) => s.taskId)).toContain('boa');
    expect(p.queue.value).toEqual([]);
    expect(JSON.parse(window.localStorage.getItem(POMODORO_REJECTED_KEY)!)).toHaveLength(1);
  });

  it('se a fila trava no meio, o que não foi enviado continua nela', async () => {
    const p = usePomodoro();
    http.post.mockResolvedValueOnce({}).mockRejectedValue(new Error('x'));
    p.queue.value = [
      { userId: 'u', record: { taskId: 'a' } as any },
      { userId: 'u', record: { taskId: 'b' } as any },
      { userId: 'u', record: { taskId: 'c' } as any },
    ];
    await p.flushQueue();
    expect(p.queue.value.map((i) => i.record.taskId)).toEqual(['b', 'c']);
    // só a que tentou e não conseguiu esperou pela conexão
    expect(p.queue.value.map((i) => Boolean(i.waited))).toEqual([true, false]);
  });
});

describe('usePomodoro: trocar de tarefa e sprint', () => {
  it('trocar a tarefa no meio do foco registra a sessão com a razão e começa outra', async () => {
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(await p.switchTask('t2', 'blocked')).toBe(true);
    expect(sessions()[0]).toMatchObject({
      taskId: 't1',
      completed: false,
      actualSeconds: 300,
      switchReason: 'blocked',
    });
    expect(p.state.value).toMatchObject({ kind: 'focus', taskId: 't2', status: 'running' });
    expect(p.display.value).toBe('25:00');
    expect(increment).not.toHaveBeenCalled();
  });

  it('trocar para a mesma tarefa em foco não faz nada; sem sessão, só começa', async () => {
    const p = usePomodoro();
    expect(await p.switchTask('t1', 'real-urgency')).toBe(true);
    expect(sessions()).toEqual([]);
    expect(await p.switchTask('t1', 'real-urgency')).toBe(false);
    expect(await p.switchTask('', 'real-urgency')).toBe(false);
  });

  it('trocar durante uma pausa de descanso encerra a pausa e começa o foco', async () => {
    const p = usePomodoro();
    p.startBreakNow('short-break');
    await p.switchTask('t1', 'energy-dropped');
    expect(sessions()[0]).toMatchObject({ kind: 'short-break', switchReason: null });
    expect(p.state.value).toMatchObject({ kind: 'focus', taskId: 't1' });
  });

  it('o sprint de 2 minutos corre por 2:00, não conta como pomodoro e para ao fim', async () => {
    const p = usePomodoro();
    expect(p.startSprint('t1')).toBe(true);
    expect(p.display.value).toBe('2:00');
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    expect(sessions()[0]).toMatchObject({ kind: 'sprint', plannedSeconds: 120, completed: true });
    expect(increment).not.toHaveBeenCalled();
    expect(p.isIdle.value).toBe(true);
    expect(notices()).toEqual(['Sprint feito: Que tal um pomodoro inteiro?']);
  });

  it('começar uma pausa à mão só vale parado', () => {
    const p = usePomodoro();
    p.startFocus('t1');
    p.startBreakNow('long-break');
    expect(p.state.value.kind).toBe('focus');
  });
});

describe('usePomodoro: som de fim', () => {
  const settings = (over: Record<string, unknown> = {}) => {
    useSettings().settings.value = { soundEnabled: true, silenceNotifications: false, ...over } as any;
  };

  it('fim de foco toca o sino de foco; fim de pausa, o de pausa; fim do sprint, o do sprint', async () => {
    settings();
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(25 * 60 * 1000);
    expect(sounds.focus).toHaveBeenCalledTimes(1);
    expect(sounds.break).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000); // a pausa termina
    expect(sounds.break).toHaveBeenCalledTimes(1);
    expect(sounds.focus).toHaveBeenCalledTimes(1);

    p.startSprint('t1');
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);
    expect(sounds.sprint).toHaveBeenCalledTimes(1);
  });

  it('com "habilitar som" desligado ou notificações silenciadas, não toca', async () => {
    settings({ soundEnabled: false });
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(25 * 60 * 1000);
    expect(sounds.focus).not.toHaveBeenCalled();

    resetPomodoroState();
    settings({ silenceNotifications: true });
    usePomodoro().startFocus('t1');
    await vi.advanceTimersByTimeAsync(25 * 60 * 1000);
    expect(sounds.focus).not.toHaveBeenCalled();
  });

  it('pular ou parar antes do fim não toca nada', async () => {
    settings();
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    await p.skip();
    expect(sounds.focus).not.toHaveBeenCalled();
    expect(sounds.break).not.toHaveBeenCalled();
  });
});

describe('Bloco Maker que sobrevive a fechar a página', () => {
  /** A página fecha e abre: só fica o que está no `localStorage`. */
  const reopen = () => {
    resetPomodoroState();
    const p = usePomodoro();
    p.init();
    return p;
  };

  it('terminado e sem o esfriamento, volta à espera e é enviado uma vez só', async () => {
    usePomodoro().startMaker('t1', 60, { intention: 'Fechar a API' });
    usePomodoro().addMakerInterruption('person', 'Porta');
    vi.setSystemTime(T0 + 60 * 60_000);
    usePomodoro().tick();
    expect(sessions()).toEqual([]);

    const p = reopen();
    expect(p.pendingMakerRecord.value).toMatchObject({ taskId: 't1', actualSeconds: 3600 });
    await vi.advanceTimersByTimeAsync(0); // a abertura termina de esvaziar a fila
    await p.commitMaker({ progress: 'Feito' });
    expect(sessions()).toHaveLength(1);
    expect(sessions()[0]).toMatchObject({
      kind: 'maker',
      completed: true,
      intention: 'Fechar a API',
      interruptions: [{ reason: 'person', note: 'Porta' }],
      debrief: { progress: 'Feito' },
    });
    expect(reopen().pendingMakerRecord.value).toBeNull();
    expect(sessions()).toHaveLength(1);
  });

  it('recarregar no meio não perde a intenção, mesmo se o bloco acabar com a página fechada', () => {
    usePomodoro().startMaker('t1', 60, { intention: 'Fechar a API' });
    vi.setSystemTime(T0 + 3 * 60 * 60_000);
    expect(reopen().pendingMakerRecord.value).toMatchObject({
      intention: 'Fechar a API',
      actualSeconds: 3600,
    });
  });

  it('começar outro bloco envia o que estava à espera, em vez de jogar fora', async () => {
    const p = usePomodoro();
    p.startMaker('t1', 60);
    vi.setSystemTime(T0 + 60 * 60_000);
    p.tick();
    expect(p.startMaker('t2', 90)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(sessions()).toMatchObject([{ kind: 'maker', taskId: 't1', completed: true }]);
    expect(p.state.value.taskId).toBe('t2');
  });

  it('numa pausa, o bloco começa e a pausa termina; num foco, não', () => {
    const p = usePomodoro();
    p.startBreakNow('short-break');
    expect(p.startMaker('t1', 60)).toBe(true);
    expect(p.state.value).toMatchObject({ kind: 'maker', taskId: 't1', status: 'running' });
    expect(p.startMaker('t2', 60)).toBe(false);
    expect(p.state.value.taskId).toBe('t1');
  });
});
