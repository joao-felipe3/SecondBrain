// Fase 17, itens 16 e 30: o navegador conta ao servidor o que corre no cronômetro, e o fim não toca duas vezes.
import { defineComponent, h, onMounted } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEVICE_KEY, resetRunningSession } from '~/composables/live/runningSession';
import { serverAnswered, watchConnection } from '~/composables/offline/connection';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { POMODORO_STATE_KEY, resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetRecoveryState, useBreakAnswer, useUltradianBreak } from '~/composables/useRecovery';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import {
  DEFAULT_POMODORO_CONFIG as CFG,
  initialState,
  start,
} from '~/composables/utils/pomodoroMachine';
import { useRunningSession } from '~/features/pomodoro/composables/useRunningSession';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), fetch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/useCombatSocket', () => ({
  useCombatSocket: () => ({ store: { state: 'IDLE' }, syncFocusEvent: vi.fn(async () => undefined) }),
}));
const sounds = vi.hoisted(() => ({ focus: vi.fn(), break: vi.fn(), vibrate: vi.fn() }));
vi.mock('~/composables/audio/focusSounds', () => ({
  playFocusEndSound: sounds.focus,
  playBreakEndSound: sounds.break,
  playSprintEndSound: vi.fn(),
}));
vi.mock('~/composables/audio/calendarSounds', () => ({ playHourglassFlipSound: vi.fn() }));
vi.mock('~/composables/ui/useHaptics', () => ({ vibrate: sounds.vibrate }));
const ENDPOINT = 'https://push.test/aqui';
const push = vi.hoisted(() => ({ endpoint: null as string | null }));
vi.mock('~/composables/usePushNotifications', () => ({
  usePushNotifications: () => ({ endpointHere: async () => push.endpoint }),
}));

enableAutoUnmount(afterEach);

const T0 = new Date('2026-12-26T12:00:00.000Z').getTime();
const MIN = 60_000;
const BREAK = { kind: 'short-break', seconds: 300 };
/** O que o navegador conta do relógio, fora o tempo. */
const FOCUS = { kind: 'focus', taskId: 't1', endpoint: ENDPOINT, onPhone: false };
const REST = { kind: 'short-break', taskId: null, endpoint: ENDPOINT, onPhone: false, next: null };

const listeners = new Set<(event: any) => void>();
/** O service worker mostrou o aviso do servidor neste aparelho. */
const pushShown = (tag = 'pomodoro') =>
  listeners.forEach((listen) => listen({ data: { type: 'push-shown', tag } }));
const system = vi.fn();
const visible = (yes: boolean) =>
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(yes ? 'visible' : 'hidden');

const sent = () => http.fetch.mock.calls.map(([, options]) => options.body);
const notices = () => useNotices().notices.value.map((n) => n.text);
const settle = () => vi.advanceTimersByTimeAsync(0);
/** Passa o tempo de uma vez, como num celular que dormiu: nenhum segundo foi contado no meio. */
const sleep = async (ms: number) => {
  vi.setSystemTime(Date.now() + ms);
  await vi.advanceTimersByTimeAsync(1000);
};
const openPage = async (setup: () => void = () => undefined) => {
  const Page = defineComponent({
    setup() {
      setup();
      onMounted(() => useRunningSession());
      return () => h('div');
    },
  });
  const page = mount(Page);
  await settle();
  return page;
};
const closePage = (page: Awaited<ReturnType<typeof openPage>>) => {
  page.unmount();
  resetPomodoroState();
  resetRunningSession();
};
const setPush = (on: boolean) =>
  (useSettings().settings.value = { pushNotificationsEnabled: on } as any);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  setActivePinia(createPinia());
  useTaskStore().incrementPomodoro = vi.fn().mockResolvedValue({}) as any;
  window.localStorage.clear();
  resetPomodoroState();
  resetRunningSession();
  resetSettingsState();
  resetRecoveryState();
  resetCharacterState();
  clearNotices();
  for (const fn of [...Object.values(http), ...Object.values(sounds), system]) fn.mockReset();
  http.post.mockResolvedValue({});
  http.fetch.mockResolvedValue({ ok: true });
  push.endpoint = ENDPOINT;
  listeners.clear();
  visible(true);
  vi.stubGlobal(
    'Notification',
    Object.assign(
      class {
        constructor(title: string) {
          system(title);
        }
      },
      { permission: 'granted' },
    ),
  );
  vi.stubGlobal('navigator', {
    serviceWorker: {
      addEventListener: (_: string, listen: any) => listeners.add(listen),
      removeEventListener: (_: string, listen: any) => listeners.delete(listen),
    },
  });
  setPush(true);
});
afterEach(() => {
  watchConnection(null);
  resetPomodoroState();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('o que o servidor fica sabendo', () => {
  it('começar, pausar e retomar mandam quanto falta, com a pausa que vem depois', async () => {
    await openPage();
    expect(http.fetch).not.toHaveBeenCalled();
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(10 * MIN);
    p.pause();
    await vi.advanceTimersByTimeAsync(20 * MIN);
    p.resume();
    await settle();
    expect(sent()).toEqual([
      { running: { ...FOCUS, secondsLeft: 1500, next: BREAK }, ended: null },
      { running: null, ended: null },
      { running: { ...FOCUS, secondsLeft: 900, next: BREAK }, ended: null },
    ]);
    const [path, { method }] = http.fetch.mock.calls[0]!;
    expect([path, method]).toEqual([
      `/running-sessions/${JSON.parse(window.localStorage.getItem(DEVICE_KEY)!).key}`,
      'PUT',
    ]);
  });

  it('no fim, conta que já mostrou aqui e que a pausa começou', async () => {
    await openPage();
    usePomodoro().startFocus('t1');
    await vi.advanceTimersByTimeAsync(25 * MIN);
    expect(sent().at(-1)).toEqual({
      running: { ...REST, secondsLeft: 300 },
      ended: { kind: 'focus', shownOn: ENDPOINT },
    });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(sent().at(-1)).toEqual({
      running: null,
      ended: { kind: 'short-break', shownOn: ENDPOINT },
    });
    expect(sent()).toHaveLength(3);
  });

  it('escondido e sem poder criar aviso do sistema (Chrome do Android), pede o aviso também aqui', async () => {
    visible(false);
    system.mockImplementation(() => {
      throw new TypeError('Illegal constructor');
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await openPage();
    usePomodoro().startMaker('t1', 60);
    await vi.advanceTimersByTimeAsync(60 * MIN);
    expect(sent().at(-1)).toEqual({ running: null, ended: { kind: 'maker', shownOn: null } });
  });

  it('pular, terminar antes ou trocar de tarefa não manda avisar', async () => {
    await openPage();
    const p = usePomodoro();
    p.startFocus('t1');
    await vi.advanceTimersByTimeAsync(5 * MIN);
    await p.finishEarly();
    await p.skip();
    p.startFocus('t1');
    await p.switchTask('t2', 'blocked');
    await settle();
    expect(sent().every((body) => body.ended === null)).toBe(true);
  });

  it('num foco longo, conta também a hora da pausa, até a tela sugeri-la; adiada, conta a nova', async () => {
    const due = (path: string) => (path.endsWith('/break/due') ? { show: true } : {});
    http.get.mockImplementation(async (path: string) =>
      path.startsWith('/recovery') ? { rhythm: { minutes: 45 } } : [],
    );
    http.post.mockImplementation(async (path: string) => due(path));
    useCharacter().snapshot.value = { status: 'active' } as any;
    await openPage(() => void useUltradianBreak());
    usePomodoro().startMaker('t1', 60);
    await settle();
    const stretch = new Date(T0).toISOString();
    expect(sent().at(-1)).toMatchObject({
      running: { secondsLeft: 3600, ultradian: { stretch, seconds: 2700 } },
    });
    await vi.advanceTimersByTimeAsync(44 * MIN);
    const before = sent().length;
    await vi.advanceTimersByTimeAsync(2 * MIN);
    expect(sent()).toHaveLength(before + 1);
    expect(sent().at(-1).running.ultradian).toBeUndefined();
    await useBreakAnswer()('snooze');
    await settle();
    expect(sent().at(-1).running.ultradian).toEqual({ stretch, seconds: 600 });
  });

  it('a pausa que só chegaria depois do fim não é contada', async () => {
    await openPage(() => void useUltradianBreak());
    usePomodoro().startMaker('t1', 60);
    await settle();
    expect(sent().at(-1).running).toEqual({
      ...{ kind: 'maker', taskId: 't1', endpoint: ENDPOINT, onPhone: false },
      ...{ secondsLeft: 3600, next: null },
    });
  });

  it('com os avisos desligados conta só o relógio, para os outros aparelhos o mostrarem', async () => {
    setPush(false);
    await openPage();
    usePomodoro().startFocus('t1');
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(sent()).toMatchObject([{ running: { secondsLeft: 1500, endpoint: null } }]);
    setPush(true);
    await settle();
    expect(sent().at(-1)).toMatchObject({ running: { secondsLeft: 1200, endpoint: ENDPOINT } });
  });

  it('sem servidor, tenta de novo com o tempo certo', async () => {
    await openPage();
    http.fetch.mockRejectedValueOnce(new Error('caiu'));
    usePomodoro().startFocus('t1');
    await vi.advanceTimersByTimeAsync(16_000);
    expect(sent().map((body) => body.running.secondsLeft)).toEqual([1500, 1485]);
    expect(usePomodoro().isRunning.value).toBe(true);
  });

  it('recarregar no meio só conta de novo, sem apagar enquanto as configurações não chegam', async () => {
    const page = await openPage();
    usePomodoro().startFocus('t1');
    await vi.advanceTimersByTimeAsync(5 * MIN);
    closePage(page);
    resetSettingsState();
    http.fetch.mockClear();
    await openPage();
    expect(http.fetch).not.toHaveBeenCalled();
    setPush(true);
    await settle();
    expect(sent()).toMatchObject([{ running: { kind: 'focus', secondsLeft: 1200 } }]);
  });

  it('uma aba parada não apaga o cronômetro da outra', async () => {
    await openPage();
    // a outra aba, do mesmo navegador, começou um foco e contou ao servidor
    window.localStorage.setItem(
      DEVICE_KEY,
      JSON.stringify({ key: 'chave-da-outra', announced: true, receives: true }),
    );
    watchConnection(async () => false);
    serverAnswered();
    setPush(true);
    await settle();
    expect(http.fetch).not.toHaveBeenCalled();
  });
});

describe('o fim que o servidor já avisou', () => {
  const saved = (state: object) =>
    window.localStorage.setItem(POMODORO_STATE_KEY, JSON.stringify(state));
  const focus = (startedAgo: number) =>
    start(initialState(), Date.now() - startedAgo, 'focus', 't1', CFG);
  const device = (over = {}) =>
    window.localStorage.setItem(
      DEVICE_KEY,
      JSON.stringify({ key: 'chave-deste', announced: true, receives: true, ...over }),
    );

  it('ao reabrir a página, só um pergaminho: sem sino, sem vibrar e sem aviso do sistema', async () => {
    saved(focus(27 * MIN));
    device();
    await openPage();
    expect(notices()).toEqual(['Pomodoro completo: Hora da pausa.']);
    expect(system).not.toHaveBeenCalled();
    expect(sounds.focus).not.toHaveBeenCalled();
    expect(sounds.vibrate).not.toHaveBeenCalled();
    // a pausa conta da hora em que o foco acabou de verdade
    expect(sent()).toEqual([{ running: { ...REST, secondsLeft: 180 }, ended: null }]);
  });

  it('com a pausa também já passada, registra as duas e avisa uma vez', async () => {
    saved(focus(60 * MIN));
    device();
    await openPage();
    const records = http.post.mock.calls.filter(([path]) => path.startsWith('/pomodoro/sessions'));
    const at = (minutes: number) => new Date(T0 - minutes * MIN).toISOString();
    expect(records.map(([, record]) => [record.kind, record.completed, record.endedAt])).toEqual([
      ['focus', true, at(35)],
      ['short-break', true, at(30)],
    ]);
    expect(notices()).toEqual(['Pausa terminada: Volte ao foco quando estiver pronto.']);
    expect(usePomodoro().isIdle.value).toBe(true);
    expect(sent()).toEqual([{ running: null, ended: null }]);
  });

  it.each([
    ['o servidor não sabia do cronômetro', { announced: false }],
    ['os avisos não chegam neste aparelho', { receives: false }],
  ])('quando %s, a tela avisa como sempre', async (_, over) => {
    saved(focus(27 * MIN));
    device(over);
    await openPage();
    expect(system).toHaveBeenCalledWith('Pomodoro completo');
    expect(sounds.focus).toHaveBeenCalledTimes(1);
  });

  it('a aba que o navegador segurou se acerta quando o aviso aparece, sem mostrar um segundo', async () => {
    visible(false);
    await openPage();
    usePomodoro().startFocus('t1');
    await settle();
    vi.setSystemTime(T0 + 25 * MIN + 4000);
    pushShown('threat');
    expect(usePomodoro().state.value.kind).toBe('focus');
    pushShown();
    expect(usePomodoro().state.value.kind).toBe('short-break');
    expect(system).not.toHaveBeenCalled();
    expect(sounds.focus).toHaveBeenCalledTimes(1);
    await settle();
    expect(sent().at(-1)).toMatchObject({ running: { secondsLeft: 296 }, ended: null });
  });

  it('ao acordar muito depois, o recado que esperava na fila não toca o sino fora de hora', async () => {
    visible(false);
    await openPage();
    usePomodoro().startFocus('t1');
    await settle();
    vi.setSystemTime(T0 + 45 * MIN);
    pushShown();
    await settle();
    expect(notices()).toEqual(['Pausa terminada: Volte ao foco quando estiver pronto.']);
    expect([sounds.focus, sounds.break, sounds.vibrate, system].map((f) => f.mock.calls.length)).toEqual(
      [0, 0, 0, 0],
    );
  });

  it('o celular que dormiu com a página aberta também não repete', async () => {
    await openPage();
    usePomodoro().startFocus('t1');
    await settle();
    await sleep(28 * MIN);
    expect(notices()).toEqual(['Pomodoro completo: Hora da pausa.']);
    expect(system).not.toHaveBeenCalled();
    expect(sent().at(-1)).toMatchObject({ ended: null });
  });
});
