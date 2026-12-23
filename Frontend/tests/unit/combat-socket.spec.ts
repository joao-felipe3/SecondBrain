import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  disconnectCombatSocket,
  setCombatSocketFactory,
  useCombatSocket,
} from '../../composables/useCombatSocket';
import { useCombatStore } from '../../stores/combat';

const api = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));

function createMockSocket() {
  const handlers = new Map<string, Array<(payload?: any) => void>>();
  const socket = {
    connected: false,
    connect: vi.fn(() => {
      socket.connected = true;
    }),
    disconnect: vi.fn(() => {
      socket.connected = false;
    }),
    emit: vi.fn(),
    on: vi.fn((event: string, cb: (payload?: any) => void) => {
      const list = handlers.get(event) ?? [];
      list.push(cb);
      handlers.set(event, list);
    }),
    trigger(event: string, payload?: any) {
      for (const cb of handlers.get(event) ?? []) {
        cb(payload);
      }
    },
  };
  return socket;
}

describe('useCombatSocket & useCombatStore (Fase 10, Fatia 3)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    disconnectCombatSocket();
  });

  it.each([
    ['/api', `${window.location.origin}/combat`],
    ['https://casa.exemplo.com/api', 'https://casa.exemplo.com/combat'],
    ['http://localhost:3000', 'http://localhost:3000/combat'],
  ])('com a API em %s, a sala continua sendo /combat', (apiBase, expected) => {
    vi.stubGlobal('useRuntimeConfig', () => ({ public: { apiBase } }));
    const factory = vi.fn(() => createMockSocket() as never);
    setCombatSocketFactory(factory);
    useCombatSocket().connect();
    expect(factory).toHaveBeenCalledWith(expected, expect.anything());
    vi.unstubAllGlobals();
  });

  it('connects to /combat namespace and updates store on combat events', () => {
    const mockSocket = createMockSocket();
    setCombatSocketFactory(() => mockSocket as never);

    const store = useCombatStore();
    const { connect, emitComboBreaker } = useCombatSocket();
    connect();

    mockSocket.trigger('connect');
    expect(store.connected).toBe(true);

    mockSocket.trigger('combat:state', {
      userId: 'default-user',
      taskId: 't-1',
      projectId: 'p-1',
      entityId: 'e-1',
      state: 'CHARGING',
      dps: 1,
      flowThresholdMinutes: 16,
      energyLevel: 60,
      energyRisk: 'normal',
      focusedSeconds: 30,
      damageDealt: 30,
      interruptionCount: 0,
      focusKind: 'focus',
      startedAt: '2026-12-10T12:00:00Z',
      interruptedAt: null,
      entity: {
        id: 'e-1',
        taskId: 't-1',
        narrativeTitle: 'Golem de Testes',
        kind: 'boss',
        monsterType: 'boss',
        maxHp: 500,
        currentHp: 500,
        status: 'active',
      },
    });
    expect(store.state).toBe('CHARGING');
    expect(store.bossHpPercent).toBe(100);

    mockSocket.trigger('combat:damage', {
      damage: 50,
      dps: 5,
      state: 'FLOW_STATE',
      currentHp: 450,
      maxHp: 500,
    });
    expect(store.state).toBe('FLOW_STATE');
    expect(store.entity?.currentHp).toBe(450);

    mockSocket.trigger('combat:critical_strike', {
      userId: 'default-user',
      entityId: 'e-1',
      taskId: 't-1',
      source: 'checklist-step',
      damage: 100,
      currentHp: 350,
      maxHp: 500,
      defeated: false,
    });
    expect(store.entity?.currentHp).toBe(350);
    expect(store.lastCriticalStrike?.source).toBe('checklist-step');

    emitComboBreaker('social-media-detected');
    expect(mockSocket.emit).toHaveBeenCalledWith('combo-breaker', {
      userId: 'default-user',
      reason: 'social-media-detected',
    });

    mockSocket.trigger('combat:interrupted', {
      userId: 'default-user',
      taskId: 't-1',
      entityId: 'e-1',
      reason: 'social-media-detected',
      interruptionCount: 1,
      at: '2026-12-10T12:15:00Z',
    });
    expect(store.state).toBe('INTERRUPTED');
    expect(store.interruptionCount).toBe(1);
  });

  it('leva o Modo Foco ao servidor em ordem, e o fim do relógio não conta como tarefa concluída', async () => {
    api.post.mockReset();
    api.post.mockResolvedValue(null);
    const { syncFocusEvent } = useCombatSocket();
    void syncFocusEvent('combat:start', { taskId: 't-1', focusKind: 'focus' });
    void syncFocusEvent('combat:interrupt', { reason: 'pause' });
    void syncFocusEvent('combat:resume');
    void syncFocusEvent('combat:tick');
    await syncFocusEvent('combat:finish');

    expect(api.post.mock.calls.map((call) => String(call[0]).split('/')[2])).toEqual([
      'start',
      'interrupt',
      'resume',
      'tick',
      'finish',
    ]);
    expect(api.post.mock.calls[0]![1]).toEqual({ taskId: 't-1', focusKind: 'focus' });
    expect(api.post.mock.calls[4]![1]).toEqual({ completed: false });
  });
});
