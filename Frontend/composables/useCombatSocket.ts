import { io, type Socket } from 'socket.io-client';
import { apiBase } from '~/composables/api/http';
import { waitForLogin } from '~/composables/api/session';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';
import {
  useCombatStore,
  type CombatInterruptedEvent,
  type CombatSnapshot,
  type CriticalStrikeEvent,
} from '~/stores/combat';

export type FocusEvent =
  'combat:start' | 'combat:tick' | 'combat:interrupt' | 'combat:resume' | 'combat:finish';

export interface FocusPayload {
  taskId?: string;
  focusKind?: 'focus' | 'maker' | 'sprint';
  reason?: string;
}

/** Recusa do Backend por falta de sessão (`combat.gateway.ts`). */
const SOCKET_UNAUTHORIZED = 'unauthorized';

export type SocketFactory = (url: string, opts: Record<string, unknown>) => Socket;

let socket: Socket | null = null;
/** Ações do foco vão ao servidor uma de cada vez: um `interrupt` não pode chegar antes do `start`. */
let focusQueue: Promise<unknown> = Promise.resolve();
let socketFactory: SocketFactory = (url, opts) => io(url, opts);

/** Permite injetar mock de `socket.io-client` nos testes unitários. */
export function setCombatSocketFactory(factory: SocketFactory | null) {
  socketFactory = factory ?? ((url, opts) => io(url, opts));
}

export function disconnectCombatSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  useCombatStore().setConnected(false);
}

export function useCombatSocket() {
  const store = useCombatStore();
  const { post, get } = useApiFetch();

  function connect(): Socket | null {
    if (typeof window === 'undefined') return null;
    if (socket?.connected) return socket;
    if (socket) {
      socket.connect();
      return socket;
    }

    const userId = getUserId();
    const base = apiBase().replace(/\/$/, '');
    const client = socketFactory(`${base}/combat`, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      withCredentials: true,
      query: { userId },
    });

    client.on('connect', () => {
      store.setConnected(true);
    });
    client.on('disconnect', (reason: string) => {
      store.setConnected(false);
      // o servidor encerrou (sessão vencida): o Socket.IO só tenta de novo sozinho quando a rede cai
      if (reason === 'io server disconnect') client.connect();
    });
    client.on('connect_error', (error: Error) => {
      if (error.message !== SOCKET_UNAUTHORIZED) return;
      void waitForLogin().then(() => {
        if (socket === client) client.connect();
      });
    });
    client.on('combat:state', (payload: CombatSnapshot) => {
      store.applySnapshot(payload);
    });
    client.on('combat:damage', (payload) => {
      store.applyDamage(payload);
    });
    client.on('combat:critical_strike', (payload: CriticalStrikeEvent) => {
      store.applyCriticalStrike(payload);
    });
    client.on('combat:interrupted', (payload: CombatInterruptedEvent) => {
      store.applyInterrupted(payload);
    });

    socket = client;
    return client;
  }

  function emitComboBreaker(reason = 'manual') {
    const userId = getUserId();
    socket?.emit('combo-breaker', { userId, reason });
  }

  /**
   * Leva o que acontece no Modo Foco ao combate. Vai por REST (funciona com ou sem o socket); o socket só traz de
   * volta o que o servidor decide sozinho (dano, crítico, interrupção do Guardião). Falha de rede não atrapalha o foco.
   */
  function syncFocusEvent(event: FocusEvent, payload: FocusPayload = {}): Promise<unknown> {
    const run = (): Promise<unknown> => {
      if (event === 'combat:start' && payload.taskId) {
        return startCombat({ taskId: payload.taskId, focusKind: payload.focusKind });
      }
      if (event === 'combat:tick') return tickCombat();
      if (event === 'combat:interrupt') return interruptCombat(payload.reason);
      if (event === 'combat:resume') return resumeCombat();
      if (event === 'combat:finish') return finishCombat(false);
      return Promise.resolve();
    };
    focusQueue = focusQueue.then(run).catch(() => undefined);
    return focusQueue;
  }

  async function refreshState() {
    const userId = encodeURIComponent(getUserId());
    const snap = await get<CombatSnapshot>(`/combat/state/${userId}`);
    if (snap) store.applySnapshot(snap);
    return snap;
  }

  async function startCombat(params: {
    taskId: string;
    projectId?: string | null;
    focusKind?: 'focus' | 'maker' | 'sprint';
  }) {
    const userId = encodeURIComponent(getUserId());
    const snap = await post<CombatSnapshot>(`/combat/start/${userId}`, params);
    if (snap) store.applySnapshot(snap);
    return snap;
  }

  async function tickCombat() {
    const userId = encodeURIComponent(getUserId());
    const snap = await post<CombatSnapshot>(`/combat/tick/${userId}`);
    if (snap) store.applySnapshot(snap);
    return snap;
  }

  async function interruptCombat(reason = 'manual') {
    const userId = encodeURIComponent(getUserId());
    const snap = await post<CombatSnapshot>(`/combat/interrupt/${userId}`, { reason });
    if (snap) store.applySnapshot(snap);
    return snap;
  }

  async function resumeCombat() {
    const userId = encodeURIComponent(getUserId());
    const snap = await post<CombatSnapshot>(`/combat/resume/${userId}`);
    if (snap) store.applySnapshot(snap);
    return snap;
  }

  async function finishCombat(completed = false) {
    const userId = encodeURIComponent(getUserId());
    const snap = await post<CombatSnapshot>(`/combat/finish/${userId}`, { completed });
    if (snap) store.applySnapshot(snap);
    return snap;
  }

  async function triggerChecklistCriticalStrike(taskId: string, stepId: string) {
    const userId = encodeURIComponent(getUserId());
    return post(`/combat/critical-strike/checklist/${userId}`, { taskId, stepId });
  }

  return {
    store,
    connect,
    disconnect: disconnectCombatSocket,
    emitComboBreaker,
    syncFocusEvent,
    refreshState,
    startCombat,
    tickCombat,
    interruptCombat,
    resumeCombat,
    finishCombat,
    triggerChecklistCriticalStrike,
  };
}
