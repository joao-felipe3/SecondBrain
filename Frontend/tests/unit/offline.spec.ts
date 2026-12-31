import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, isUnreachable } from '~/composables/api/http';
import {
  checkConnection,
  offline,
  onReconnect,
  watchConnection,
} from '~/composables/offline/connection';
import {
  OUTBOX_KEY,
  OUTBOX_REJECTED_KEY,
  openOutbox,
  outboxItems,
  sendOutbox,
} from '~/composables/offline/outbox';
import { rememberMood } from '~/composables/offline/answers';
import { forgetReads, isKeptRead, loadRead, saveRead } from '~/composables/offline/readCache';
import { snapshotForToday } from '~/composables/offline/snapshot';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { useBrainDump } from '~/composables/useBrainDump';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { useTaskStore } from '~/stores/task';

/** Servidor de mentira que pode cair: sem ele, o `$fetch` falha como o do navegador. */
const server = { up: true, calls: [] as Array<{ method: string; path: string; body?: any }> };
let answer: (path: string, method: string) => unknown = () => ({});
const fail = (statusCode: number, data?: unknown) =>
  Object.assign(new Error(String(statusCode)), { statusCode, data });

/** O Cache Storage do navegador, que o jsdom não tem. */
function fakeCaches() {
  const stores = new Map<string, Map<string, string>>();
  return {
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, string>();
      stores.set(name, store);
      return {
        put: async (key: string, response: Response) => void store.set(key, await response.text()),
        match: async (key: string) => (store.has(key) ? new Response(store.get(key)) : undefined),
      };
    },
    delete: async (name: string) => stores.delete(name),
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
  server.up = true;
  server.calls = [];
  answer = () => ({});
  window.localStorage.clear();
  openOutbox();
  resetCharacterState();
  resetPomodoroState();
  clearNotices();
  vi.stubGlobal('caches', fakeCaches());
  vi.stubGlobal('$fetch', async (url: string, options: { method: string; body?: unknown }) => {
    const path = url.replace('http://localhost:3000', '');
    if (!server.up) throw new TypeError('Failed to fetch');
    server.calls.push({ method: options.method, path, body: options.body });
    return answer(path, options.method);
  });
  watchConnection(async () => server.up);
});
afterEach(() => {
  watchConnection(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('conexão', () => {
  it('uma falha só vira "sem conexão" quando o servidor também não responde à pergunta', async () => {
    answer = () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(apiRequest('/ai/status')).rejects.toThrow();
    await flushPromises();
    expect(offline.value).toBe(false);

    server.up = false;
    await expect(apiRequest('/ai/status')).rejects.toThrow();
    await flushPromises();
    expect(offline.value).toBe(true);
  });

  it('avisa quem espera quando ela volta, uma vez', async () => {
    const back = vi.fn();
    const off = onReconnect(back);
    server.up = false;
    await checkConnection();
    await checkConnection();
    server.up = true;
    await checkConnection();
    await apiRequest('/x');
    expect(back).toHaveBeenCalledTimes(1);
    off();
  });

  it('diferencia servidor fora do ar de recusa do Backend', () => {
    expect(isUnreachable(fail(502, '<html>'))).toBe(true);
    expect(isUnreachable(fail(503, { statusCode: 503, message: 'IA desligada' }))).toBe(false);
    expect(isUnreachable(fail(500))).toBe(false);
    expect(isUnreachable(new DOMException('cancelado', 'AbortError'))).toBe(false);
  });
});

describe('leituras guardadas', () => {
  it('sem servidor, devolve a última resposta; a que nunca foi feita continua sendo erro', async () => {
    answer = (path) => (path === '/tasks' ? [{ _id: 't1' }] : []);
    await apiRequest('/tasks');
    await flushPromises();
    server.up = false;
    expect(await apiRequest('/tasks')).toEqual([{ _id: 't1' }]);
    await expect(apiRequest('/projects')).rejects.toMatchObject({ status: 0 });
    await forgetReads();
    await expect(apiRequest('/tasks')).rejects.toMatchObject({ status: 0 });
  });

  it('não esconde a recusa do servidor atrás da cópia', async () => {
    await saveRead('/tasks', []);
    answer = () => {
      throw fail(500, { statusCode: 500, message: 'quebrou' });
    };
    await expect(apiRequest('/tasks')).rejects.toThrow('quebrou');
  });

  it('com sinal fraco, mostra a cópia sem esperar o pedido desistir', async () => {
    vi.useFakeTimers();
    await saveRead('/tasks', [{ _id: 't1' }]);
    answer = () => new Promise(() => undefined);
    watchConnection(async () => false);
    const reading = apiRequest('/tasks');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await reading).toEqual([{ _id: 't1' }]);
  });

  it('guarda só as leituras que montam as salas', () => {
    for (const path of [
      '/tasks',
      '/character/u?tzOffsetMinutes=180',
      '/cognitive/u/brain-dump?status=inbox',
      '/training/exercises',
      '/training/microcycles/week?weekStart=2026-12-28',
      '/training/workouts?limit=30',
    ])
      expect(isKeptRead(path)).toBe(true);
    for (const path of ['/auth/me', '/tasks/1', '/journal/days', '/character/u/ledger'])
      expect(isKeptRead(path)).toBe(false);
  });

  it('a cópia de ontem aberta hoje deixa os check-ins por fazer', () => {
    const now = new Date(2026, 11, 23, 8);
    const kept = {
      mood: {
        value: 'neutral',
        label: 'Neutro',
        at: new Date(2026, 11, 22, 20).toISOString(),
        today: true,
      },
      dayEnergy: { day: '2026-12-22', checkedIn: true, level: 80, mode: 'berserk', factor: 1.2 },
    };
    expect(snapshotForToday(kept as any, now)).toMatchObject({
      mood: { today: false, nextInMinutes: 0 },
      dayEnergy: { day: '2026-12-23', checkedIn: false, level: null, mode: 'normal', factor: 1 },
    });
    const today = { ...kept, dayEnergy: { ...kept.dayEnergy, day: '2026-12-23' } };
    expect(snapshotForToday(today as any, now).dayEnergy).toEqual(today.dayEnergy);
  });
});

describe('o que é feito sem internet', () => {
  it('o check-in vale na hora, sobrevive a reabrir e vai com a hora original', async () => {
    await saveRead('/character/default-user', { status: 'active', mood: null });
    await saveRead('/player/default-user', { mood: 'neutro', moodAt: null });
    server.up = false;
    const character = useCharacter();
    await character.fetchCharacter();
    expect(await character.checkIn('productive')).toBe(true);
    expect(character.snapshot.value?.mood).toMatchObject({ value: 'productive', today: true });

    resetCharacterState();
    openOutbox();
    await character.fetchCharacter();
    expect(character.snapshot.value?.mood).toMatchObject({ value: 'productive', today: true });
    expect(await loadRead('/player/default-user')).toMatchObject({ mood: 'produtivo' });

    server.up = true;
    const [kept] = outboxItems.value;
    expect(await sendOutbox()).toHaveLength(1);
    expect(server.calls).toEqual([
      {
        method: 'POST',
        path: '/character/default-user/check-in',
        body: { mood: 'productive', at: kept!.at },
      },
    ]);
    expect(outboxItems.value).toEqual([]);
    expect(await sendOutbox()).toEqual([]);
  });

  it('o humor marcado na ficha do herói também muda a cópia da ficha do jogo', async () => {
    await saveRead('/character/u', { mood: null });
    await rememberMood('u', 'distracao', new Date().toISOString());
    expect(await loadRead('/character/u')).toMatchObject({ mood: { value: 'distracted' } });
  });

  it('o pensamento fica na lista e, se a resposta se perder, o reenvio leva o mesmo id', async () => {
    const dump = useBrainDump();
    let sentId = '';
    answer = () => {
      sentId = server.calls.at(-1)!.body.clientId;
      throw new TypeError('conexão caiu depois de enviar');
    };
    expect(await dump.capture('Ligar para o banco')).toMatchObject({ text: 'Ligar para o banco' });
    expect(dump.waiting.value).toEqual([{ id: expect.any(String), text: 'Ligar para o banco' }]);
    answer = () => ({});
    await sendOutbox();
    expect(server.calls.at(-1)!.body).toMatchObject({
      clientId: sentId,
      capturedAt: expect.any(String),
    });
    expect(dump.waiting.value).toEqual([]);
  });

  it('o pensamento capturado durante o foco chega à Caixa de Descarga', async () => {
    usePomodoro().addSessionIntrusion('comprar pão');
    await flushPromises();
    expect(server.calls.at(-1)).toMatchObject({
      path: '/cognitive/default-user/brain-dump',
      body: { text: 'comprar pão', source: 'focus-intrusion' },
    });
  });

  it('os pensamentos que ficaram presos no navegador entram na fila', () => {
    const old = [{ text: 'ideia antiga', createdAt: '2026-12-01T10:00:00.000Z' }];
    window.localStorage.setItem('secondbrain:braindump:pending', JSON.stringify(old));
    openOutbox();
    expect(outboxItems.value[0]!.body).toMatchObject({
      text: 'ideia antiga',
      capturedAt: '2026-12-01T10:00:00.000Z',
    });
    openOutbox();
    expect(outboxItems.value).toHaveLength(1);
  });

  it('o pomodoro terminado sem internet conta na tarefa e é somado depois', async () => {
    server.up = false;
    const store = useTaskStore();
    store.tasks = [{ _id: 't1', pomodorosDid: 2 }] as any;
    await store.incrementPomodoro('t1');
    expect(store.tasks[0]!.pomodorosDid).toBe(3);
    server.up = true;
    await sendOutbox();
    expect(server.calls).toMatchObject([
      {
        method: 'PATCH',
        path: '/tasks/t1/increment-pomodoro',
        body: { operationId: expect.any(String) },
      },
    ]);
  });
});

describe('envio', () => {
  const put = (...paths: string[]) => {
    const items = paths.map((path) => ({
      id: path,
      kind: 'mood',
      method: 'POST',
      path,
      body: {},
      at: '',
    }));
    window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
    openOutbox();
  };
  const left = () => outboxItems.value.map((item) => item.path);

  it('para na falta de rede; o que o servidor recusa sai da fila com um aviso', async () => {
    put('/recusado', '/quebra', '/ok', '/sem-rede', '/depois');
    answer = (path) => {
      if (path === '/recusado') throw fail(400, { message: 'mais de 7 dias' });
      if (path === '/quebra') throw fail(500, { message: 'erro' });
      if (path === '/sem-rede') throw new TypeError('Failed to fetch');
      return {};
    };
    expect((await sendOutbox()).map((item) => item.path)).toEqual(['/ok']);
    expect(left()).toEqual(['/quebra', '/sem-rede', '/depois']);
    expect(JSON.parse(window.localStorage.getItem(OUTBOX_REJECTED_KEY)!)).toHaveLength(1);
    expect(useNotices().notices.value.map((n) => n.text)).toEqual([
      expect.stringContaining('mais de 7 dias'),
    ]);
  });

  it('dois pedidos de envio ao mesmo tempo mandam cada item uma vez', async () => {
    put('/a', '/b');
    await Promise.all([sendOutbox(), sendOutbox()]);
    expect(server.calls.map((call) => call.path)).toEqual(['/a', '/b']);
  });
});
