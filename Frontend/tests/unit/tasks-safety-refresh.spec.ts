import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { handleLiveMessage, stopLiveUpdates } from '~/composables/live/useLiveUpdates';
import {
  SAFETY_CHECK_MS,
  SAFETY_REFRESH_MS,
  useTasksSafetyRefresh,
} from '~/features/tasks/composables/useTasksSafetyRefresh';

const store = vi.hoisted(() => ({ lastLoadedAt: 0, loadTasks: vi.fn() }));
vi.mock('~/stores/task', () => ({ useTaskStore: () => store }));

const connect = () => handleLiveMessage(JSON.stringify({ type: 'ready' }));

describe('rede de segurança do mural', () => {
  let wrapper: VueWrapper;
  let hidden = false;

  beforeEach(() => {
    vi.useFakeTimers();
    hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    store.loadTasks.mockReset().mockImplementation(() => {
      store.lastLoadedAt = Date.now();
    });
    store.lastLoadedAt = Date.now();
    wrapper = mount({ setup: () => useTasksSafetyRefresh(), template: '<i />' });
  });
  afterEach(() => {
    wrapper.unmount();
    stopLiveUpdates();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('com os avisos ao vivo, a lista inteira só volta a ser buscada depois de alguns minutos', () => {
    connect();
    vi.advanceTimersByTime(SAFETY_REFRESH_MS - SAFETY_CHECK_MS);
    expect(store.loadTasks).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SAFETY_CHECK_MS);
    expect(store.loadTasks).toHaveBeenCalledTimes(1);
  });

  it('sem conexão ao vivo, segue buscando no ritmo de antes', () => {
    vi.advanceTimersByTime(SAFETY_CHECK_MS * 3);
    expect(store.loadTasks).toHaveBeenCalledTimes(3);
  });

  it('com a aba escondida não busca; ao voltar, confere na hora', () => {
    connect();
    hidden = true;
    vi.advanceTimersByTime(SAFETY_REFRESH_MS * 2);
    expect(store.loadTasks).not.toHaveBeenCalled();
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(store.loadTasks).toHaveBeenCalledTimes(1);
  });

  it('fora do mural, para', () => {
    wrapper.unmount();
    vi.advanceTimersByTime(SAFETY_REFRESH_MS);
    expect(store.loadTasks).not.toHaveBeenCalled();
  });
});
