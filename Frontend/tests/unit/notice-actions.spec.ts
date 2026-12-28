/**
 * Fase 17, item 31: os botões de um aviso que mexem no relógio deste navegador.
 */
import { defineComponent, h } from 'vue';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { useNoticeActions } from '~/features/pomodoro/composables/useNoticeActions';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), fetch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/useCombatSocket', () => ({
  useCombatSocket: () => ({ syncFocusEvent: vi.fn(), store: { state: 'IDLE' } }),
}));
vi.mock('~/composables/audio/focusSounds', () => ({
  playFocusEndSound: vi.fn(),
  playBreakEndSound: vi.fn(),
  playSprintEndSound: vi.fn(),
}));
vi.mock('~/composables/audio/calendarSounds', () => ({ playHourglassFlipSound: vi.fn() }));
const answerBreak = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useRecovery', () => ({ useBreakAnswer: () => answerBreak }));

enableAutoUnmount(afterEach);

const T0 = new Date('2026-12-27T12:00:00.000Z').getTime();
const listeners = new Set<(event: any) => void>();
const tap = (action: string, taskId: string | null = 't1', at = Date.now()) =>
  listeners.forEach((listen) => listen({ data: { type: 'notice-action', action, at, taskId } }));
const notices = () => useNotices().notices.value.map((n) => n.text);
const open = () =>
  mount(
    defineComponent({
      setup() {
        useNoticeActions();
        return () => h('div');
      },
    }),
  );
const clock = () => {
  const { kind, status, plannedSeconds, taskId } = usePomodoro().state.value;
  return { kind, status, plannedSeconds, taskId };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  setActivePinia(createPinia());
  useTaskStore().incrementPomodoro = vi.fn().mockResolvedValue({}) as any;
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  resetPomodoroState();
  clearNotices();
  for (const fn of [...Object.values(http), answerBreak]) fn.mockReset();
  http.post.mockResolvedValue({});
  listeners.clear();
  vi.stubGlobal('navigator', {
    serviceWorker: {
      addEventListener: (_: string, listen: any) => listeners.add(listen),
      removeEventListener: (_: string, listen: any) => listeners.delete(listen),
    },
  });
});
afterEach(() => {
  resetPomodoroState();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('"Mais 10 min"', () => {
  it('no fim do foco, troca a pausa que começou por 10 min na mesma missão', () => {
    open();
    usePomodoro().startBreakNow('short-break');
    tap('more10');
    expect(clock()).toEqual({ kind: 'sprint', status: 'running', plannedSeconds: 600, taskId: 't1' });
  });

  it('no fim da pausa, dá mais 10 min de pausa', () => {
    open();
    tap('more10', null);
    expect(clock()).toMatchObject({ kind: 'short-break', plannedSeconds: 600, taskId: null });
  });

  it('não mexe num foco que a pessoa já começou', () => {
    open();
    usePomodoro().startFocus('outra');
    tap('more10');
    expect(clock()).toMatchObject({ kind: 'focus', taskId: 'outra' });
    expect(notices()).toContain('O relógio já está correndo.');
  });

  it('o mesmo toque vale uma vez, e um aviso antigo não liga o relógio', () => {
    open();
    tap('more10', null, T0);
    usePomodoro().pause();
    void usePomodoro().skip();
    tap('more10', null, T0);
    expect(usePomodoro().isIdle.value).toBe(true);
    tap('more10', null, T0 - 31 * 60_000);
    expect(usePomodoro().isIdle.value).toBe(true);
    expect(notices()).toContain('Este aviso é antigo: o relógio ficou como estava.');
  });
});

describe('no app Android', () => {
  it('o toque contado pela parte nativa vale', () => {
    open();
    const detail = { action: 'more10', at: Date.now(), taskId: 't1' };
    window.dispatchEvent(new CustomEvent('secondbrain:notice-action', { detail }));
    expect(clock()).toMatchObject({ kind: 'sprint', plannedSeconds: 600, taskId: 't1' });
  });
});

describe('com o app fechado', () => {
  it('o toque vem no endereço, que é limpo, e vale', () => {
    window.history.replaceState(null, '', `/?notice=more10&at=${T0}&task=t9&x=1`);
    open();
    expect(clock()).toMatchObject({ kind: 'sprint', taskId: 't9' });
    expect(window.location.search).toBe('?x=1');
  });
});

describe('"Pausar"', () => {
  it('para o relógio do foco e responde a pausa', () => {
    open();
    usePomodoro().startFocus('t1');
    tap('pause', '');
    expect(usePomodoro().isPaused.value).toBe(true);
    expect(answerBreak).toHaveBeenCalledWith('pause');
  });
});
