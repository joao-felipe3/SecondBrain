// Fase 17, item 21: a linha do cronômetro que corre em outro aparelho.
import { defineComponent, h } from 'vue';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleLiveMessage, resetLiveHandlers } from '~/composables/live/useLiveUpdates';
import OtherTimerLine from '~/features/pomodoro/components/OtherTimerLine.vue';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

enableAutoUnmount(afterEach);

const MIN = 60_000;
const open = async () => {
  const page = mount(defineComponent({ render: () => h(OtherTimerLine) }));
  await vi.advanceTimersByTimeAsync(0);
  return page;
};

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  resetLiveHandlers();
  http.get.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('cronômetro em outro aparelho', () => {
  it('diz o que corre, onde e quanto falta, e some quando o tempo acaba', async () => {
    http.get.mockResolvedValue([{ kind: 'focus', secondsLeft: 720, onPhone: false }]);
    const page = await open();
    expect(page.text()).toBe('Foco no computador · faltam 12 min');

    await vi.advanceTimersByTimeAsync(11 * MIN);
    expect(page.text()).toBe('Foco no computador · falta 1 min');
    await vi.advanceTimersByTimeAsync(MIN);
    expect(page.text()).toBe('');
  });

  it('busca de novo quando o outro aparelho começa ou para', async () => {
    http.get.mockResolvedValue([]);
    const page = await open();
    expect(page.text()).toBe('');

    http.get.mockResolvedValue([{ kind: 'short-break', secondsLeft: 300, onPhone: true }]);
    handleLiveMessage(JSON.stringify({ type: 'view.updated', view: 'pomodoro' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(page.text()).toBe('Pausa no celular · faltam 5 min');
  });
});
