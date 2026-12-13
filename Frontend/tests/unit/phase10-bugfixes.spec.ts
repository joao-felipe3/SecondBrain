import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePomodoro } from '../../composables/usePomodoro';
import {
  resetPushNotificationsState,
  usePushNotifications,
} from '../../composables/usePushNotifications';

const combatSyncMock = vi.fn().mockResolvedValue(undefined);
const apiFetchMock = vi.fn().mockResolvedValue({ ok: true });

vi.mock('~/composables/useCombatSocket', () => ({
  useCombatSocket: () => ({
    syncFocusEvent: combatSyncMock,
  }),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => ({
    apiBase: 'http://localhost:3000',
    fetch: apiFetchMock,
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
  }),
}));

describe('Regressão Fase 10 Frontend (Maker resume & Push unsubscribe)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    combatSyncMock.mockReset();
    apiFetchMock.mockReset();
    resetPushNotificationsState();
    usePomodoro().skip();
  });

  afterEach(() => {
    usePomodoro().skip();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('retoma combate automaticamente após interrupção no Bloco Maker', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-13T10:00:00.000Z'));

    const pom = usePomodoro();
    expect(pom.startMaker('task-maker-1', 60, { intention: 'Focar' })).toBe(true);
    expect(combatSyncMock).toHaveBeenCalledWith('combat:start', {
      taskId: 'task-maker-1',
      focusKind: 'maker',
    });

    pom.addMakerInterruption('person', 'Pergunta rápida');
    expect(combatSyncMock).toHaveBeenCalledWith('combat:interrupt', { reason: 'person' });

    vi.advanceTimersByTime(5000);
    pom.tick();
    expect(combatSyncMock).toHaveBeenCalledWith('combat:resume');
  });

  it('envia DELETE /notifications/push/subscribe com userId e endpoint ao desligar push', async () => {
    const unsubscribeMock = vi.fn().mockResolvedValue(true);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        serviceWorker: {
          getRegistration: vi.fn().mockResolvedValue({
            pushManager: {
              getSubscription: vi.fn().mockResolvedValue({
                endpoint: 'https://push.example/sub-1',
                unsubscribe: unsubscribeMock,
              }),
            },
          }),
        },
      },
    });

    const push = usePushNotifications();
    push.supported.value = true;
    await push.disablePushNotifications();

    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
    expect(apiFetchMock).toHaveBeenCalledWith('/notifications/push/subscribe', {
      method: 'DELETE',
      body: { userId: 'default-user', endpoint: 'https://push.example/sub-1' },
    });
  });
});
