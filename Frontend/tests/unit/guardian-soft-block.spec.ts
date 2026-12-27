import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { resetMonitoringState } from '~/composables/useMonitoring';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetSettingsState, useSettings, type Settings } from '~/composables/useSettings';
import GuardianSoftBlockCard from '~/features/monitoring/components/GuardianSoftBlockCard.vue';
import { useGuardianFocus } from '~/features/monitoring/composables/useGuardianFocus';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/useCombatSocket', () => ({
  useCombatSocket: () => ({ connect: vi.fn(), syncFocusEvent: vi.fn(async () => null) }),
}));

enableAutoUnmount(afterEach);

const setSettings = (patch: Partial<Settings>) => {
  useSettings().settings.value = patch as Settings;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'));
  setActivePinia(createPinia());
  window.localStorage.clear();
  resetMonitoringState();
  resetPomodoroState();
  resetSettingsState();
  for (const mock of Object.values(http)) mock.mockReset().mockResolvedValue({});
});
afterEach(() => {
  resetPomodoroState();
  vi.useRealTimers();
});

describe('aviso da sessão ao Guardião (Fase 13, item 9)', () => {
  const start = () => {
    useTaskStore().tasks = [{ _id: 't1', name: 'Ler o capítulo 3' }] as never;
    return mount(
      defineComponent({
        setup() {
          useGuardianFocus();
          return () => h('div');
        },
      }),
    );
  };
  const sent = () =>
    http.post.mock.calls.filter(([url]) => String(url).endsWith('/guardian/focus')).map((c) => c[1]);

  it('avisa o começo, a pausa e a volta, com a tarefa e a hora do fim', async () => {
    setSettings({ monitoringEnabled: true, pomodoroFocusMin: 25 });
    start();
    expect(sent()).toEqual([]);
    const pomodoro = usePomodoro();
    pomodoro.startFocus('t1');
    await flushPromises();
    expect(sent()).toEqual([
      { phase: 'focus', endsAt: '2026-12-22T12:25:00.000Z', taskName: 'Ler o capítulo 3' },
    ]);
    pomodoro.pause();
    await flushPromises();
    expect(sent().at(-1)).toEqual({});
    vi.setSystemTime(new Date('2026-12-22T12:10:00.000Z'));
    pomodoro.resume();
    await flushPromises();
    expect(sent().at(-1)).toMatchObject({ endsAt: '2026-12-22T12:35:00.000Z' });
  });

  it('a pausa do ciclo vai como pausa, e o relógio andando não repete o aviso', async () => {
    setSettings({ monitoringEnabled: true, pomodoroShortBreakMin: 5 });
    start();
    const pomodoro = usePomodoro();
    pomodoro.startBreakNow('short-break');
    await flushPromises();
    vi.setSystemTime(new Date('2026-12-22T12:01:00.000Z'));
    pomodoro.tick();
    await flushPromises();
    expect(sent()).toEqual([{ phase: 'break', endsAt: '2026-12-22T12:05:00.000Z' }]);
  });

  it('com o monitoramento desligado, não avisa nada', async () => {
    setSettings({ monitoringEnabled: false });
    start();
    usePomodoro().startFocus('t1');
    await flushPromises();
    expect(sent()).toEqual([]);
  });
});

describe('cartão do bloqueio suave', () => {
  const mountCard = (softBlock = { focus: true, breaks: true }) =>
    mount(GuardianSoftBlockCard, { props: { softBlock } });

  it('cada interruptor muda só a sua parte, e a lista some com a pausa desligada', async () => {
    const w = mountCard();
    await w.findAll('input[type="checkbox"]')[1]!.trigger('change');
    expect(w.emitted('change')?.at(-1)).toEqual([{ breaks: false }]);
    expect(mountCard({ focus: true, breaks: false }).find('.add-pattern').exists()).toBe(false);
  });

  it('acrescenta e tira sites da pausa, e recusa o que não é site', async () => {
    setSettings({ breakBlockedDomains: ['x.com'] });
    http.patch.mockImplementation(async (_url: string, body: Partial<Settings>) => body);
    const w = mountCard();
    const input = w.find('.add-pattern input');
    await input.setValue('youtube');
    await w.find('.add-pattern').trigger('submit');
    await flushPromises();
    expect(w.find('[role="alert"]').text()).toContain('youtube.com');
    expect(http.patch).not.toHaveBeenCalled();

    await input.setValue('https://www.YouTube.com/watch?v=1');
    await w.find('.add-pattern').trigger('submit');
    await flushPromises();
    expect(http.patch.mock.calls[0]?.[1]).toEqual({ breakBlockedDomains: ['x.com', 'youtube.com'] });
    await w.find('[aria-label="Remover x.com"]').trigger('click');
    await flushPromises();
    expect(http.patch.mock.calls[1]?.[1]).toEqual({ breakBlockedDomains: ['youtube.com'] });
  });
});
