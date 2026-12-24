// Fase 17, item 42: a distribuição do dia, o peso e o exercício são os mesmos em todo aparelho.
import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkConnection, watchConnection } from '~/composables/offline/connection';
import { openOutbox, outboxItems, sendOutbox } from '~/composables/offline/outbox';
import { cachedLayout, pullLayout, saveLayout } from '~/features/day/composables/dayLayout';
import {
  useWellbeingStore,
  WELLBEING_ENTRIES_KEY,
  WELLBEING_SETTINGS_KEY,
  WELLBEING_SYNCED_KEY,
} from '~/stores/wellbeing';

const DAY = '2026-12-24';

/** Servidor de mentira com memória. `refuse` faz uma rota responder erro. */
const server = {
  up: true,
  refuse: null as string | null,
  layouts: new Map<string, any>(),
  entries: new Map<string, any>(),
  settings: null as any,
};
function respond(method: string, path: string, body: any): unknown {
  if (server.refuse === `${method} ${path}`)
    throw Object.assign(new Error('500'), { statusCode: 500, data: { statusCode: 500 } });
  if (path === '/day-layout') return void server.layouts.set(body.day, { ...body, savedAt: 'agora' });
  if (path.startsWith('/day-layout?')) {
    const day = path.split('date=')[1]!;
    return server.layouts.get(day) ?? { day, placements: [], resumeAt: null, savedAt: null };
  }
  if (path === '/wellbeing/entries')
    return body.entries.forEach((entry: any) => server.entries.set(entry.id, entry));
  if (path === '/wellbeing/settings') return void (server.settings = body);
  if (path === '/wellbeing' && method === 'DELETE') {
    server.entries.clear();
    return void (server.settings = null);
  }
  if (path === '/wellbeing') return { entries: [...server.entries.values()], settings: server.settings };
  return {};
}

/** Troca de aparelho: outro navegador, sem nada guardado, falando com o mesmo servidor. */
function otherDevice(kept: Record<string, string> = {}) {
  window.localStorage.clear();
  for (const [key, value] of Object.entries(kept)) window.localStorage.setItem(key, value);
  setActivePinia(createPinia());
  openOutbox();
}
const thisDevice = () => ({ ...window.localStorage }) as Record<string, string>;
const goOffline = async () => {
  server.up = false;
  await checkConnection();
};
const goOnline = async () => {
  server.up = true;
  await checkConnection();
  await sendOutbox();
};

beforeEach(() => {
  Object.assign(server, { up: true, refuse: null, settings: null });
  server.layouts.clear();
  server.entries.clear();
  otherDevice();
  vi.stubGlobal('$fetch', async (url: string, options: { method: string; body?: unknown }) => {
    await Promise.resolve();
    if (!server.up) throw new TypeError('Failed to fetch');
    return respond(options.method, url.replace('http://localhost:3000', ''), options.body);
  });
  watchConnection(async () => server.up);
});
afterEach(async () => {
  await flushPromises();
  watchConnection(null);
  vi.unstubAllGlobals();
});

describe('distribuição do dia', () => {
  const layout = (assignments: Record<string, number>, resumeAt: number | null = null) => ({
    assignments,
    resumeAt,
  });

  it('aparece em outro aparelho com a mesma ordem', async () => {
    await saveLayout(DAY, layout({ z: 1, a: 0, m: 1 }, 600));
    otherDevice();
    const pulled = await pullLayout(DAY);
    expect(pulled).toEqual(layout({ z: 1, a: 0, m: 1 }, 600));
    expect(Object.keys(pulled!.assignments)).toEqual(['z', 'a', 'm']);
    expect(cachedLayout(DAY)).toEqual(pulled);
  });

  it('o dia esvaziado em outro aparelho fica vazio aqui', async () => {
    await saveLayout(DAY, layout({ a: 0 }));
    const mine = thisDevice();
    otherDevice();
    await saveLayout(DAY, layout({}));
    otherDevice(mine);
    expect(await pullLayout(DAY)).toEqual(layout({}));
  });

  it('o que só existia neste navegador sobe na primeira leitura', async () => {
    window.localStorage.setItem(`day-allocation:${DAY}`, JSON.stringify({ a: 0 }));
    expect(await pullLayout(DAY)).toBeNull();
    await flushPromises();
    expect(server.layouts.get(DAY)).toMatchObject({ placements: [{ taskId: 'a', window: 0 }] });
  });

  it('sem internet guarda só a última versão, que vale ao voltar', async () => {
    await saveLayout(DAY, layout({ a: 0 }));
    await goOffline();
    await saveLayout(DAY, layout({ a: 0, b: 1 }));
    await saveLayout(DAY, layout({ b: 1 }));
    expect(outboxItems.value).toHaveLength(1);
    expect(await pullLayout(DAY)).toBeNull();
    await goOnline();
    expect(server.layouts.get(DAY).placements).toEqual([{ taskId: 'b', window: 1 }]);
  });

  it('mudanças seguidas, uma durante o envio da outra, terminam na última', async () => {
    await Promise.all([{ a: 0 }, { a: 1 }, { a: 2 }].map((plan) => saveLayout(DAY, layout(plan))));
    expect(server.layouts.get(DAY).placements).toEqual([{ taskId: 'a', window: 2 }]);
    expect(outboxItems.value).toEqual([]);
  });

  it('a resposta de uma leitura antiga não desfaz o que acabou de ser mexido', async () => {
    await saveLayout(DAY, layout({ a: 0 }));
    const reading = pullLayout(DAY);
    await Promise.resolve();
    void saveLayout(DAY, layout({ a: 1 }));
    expect(await reading).toBeNull();
    expect(cachedLayout(DAY).assignments).toEqual({ a: 1 });
  });
});

describe('peso, exercício e energia', () => {
  const opened = async () => {
    const store = useWellbeingStore();
    store.load();
    await flushPromises();
    return store;
  };
  const weights = (store: { entries: Array<{ value: number }> }) => store.entries.map((e) => e.value);
  const old = (id: string, value: number) => ({ id, at: Date.now() - 1000, kind: 'weight', value });

  it('o registro e a preferência aparecem em outro aparelho', async () => {
    const store = await opened();
    store.log({ weightKg: 80 });
    store.setBodyFollowsLogs(true);
    await flushPromises();
    otherDevice();
    const other = await opened();
    expect(weights(other)).toEqual([80]);
    expect(other.settings).toEqual({ bodyFollowsLogs: true });
  });

  it('o que já estava no navegador sobe uma vez, sem apagar o que veio de outro aparelho', async () => {
    server.entries.set('b', old('b', 82));
    otherDevice({
      [WELLBEING_ENTRIES_KEY]: JSON.stringify([old('a', 80)]),
      [WELLBEING_SETTINGS_KEY]: JSON.stringify({ bodyFollowsLogs: true, baselineKg: 79 }),
    });
    const store = await opened();
    expect(weights(store).sort()).toEqual([80, 82]);
    expect([...server.entries.keys()].sort()).toEqual(['a', 'b']);
    expect(server.settings).toEqual({ bodyFollowsLogs: true, baselineKg: 79 });
  });

  it('o que foi apagado em outro aparelho não volta', async () => {
    const store = await opened();
    store.log({ weightKg: 80 });
    store.setBodyFollowsLogs(true);
    await flushPromises();
    const mine = thisDevice();
    otherDevice();
    (await opened()).clearAll();
    await flushPromises();
    expect(server.entries.size).toBe(0);

    otherDevice(mine);
    const back = await opened();
    expect(back.entries).toEqual([]);
    expect(back.settings).toEqual({ bodyFollowsLogs: false });
    expect(server).toMatchObject({ settings: null });
  });

  it('registrado sem internet, fica aqui e sobe quando ela volta', async () => {
    const store = await opened();
    await goOffline();
    store.log({ weightKg: 80, exerciseMinutes: 30 });
    await store.sync();
    expect(store.entries).toHaveLength(2);
    expect(server.entries.size).toBe(0);
    await goOnline();
    expect(server.entries.size).toBe(2);
  });

  it('apagar sem internet descarta o que esperava envio', async () => {
    const store = await opened();
    await goOffline();
    store.log({ weightKg: 80 });
    store.clearAll();
    expect(outboxItems.value).toMatchObject([{ method: 'DELETE', path: '/wellbeing' }]);
  });

  it('um "apagar" que falhou não leva junto o registro feito depois', async () => {
    const store = await opened();
    server.refuse = 'DELETE /wellbeing';
    store.clearAll();
    await flushPromises();
    store.log({ weightKg: 90 });
    await flushPromises();
    server.refuse = null;
    await sendOutbox();
    expect([...server.entries.values()]).toMatchObject([{ value: 90 }]);
    expect(outboxItems.value).toEqual([]);
  });

  it('ao sair, a cópia some do navegador; sem ter subido, fica', async () => {
    const entries = JSON.stringify([old('a', 80)]);
    otherDevice({ [WELLBEING_ENTRIES_KEY]: entries });
    await useWellbeingStore().forgetCopy();
    expect(window.localStorage.getItem(WELLBEING_ENTRIES_KEY)).toBe(entries);

    const store = await opened();
    expect(window.localStorage.getItem(WELLBEING_SYNCED_KEY)).toBe('true');
    await store.forgetCopy();
    expect(window.localStorage.getItem(WELLBEING_ENTRIES_KEY)).toBeNull();
    expect(server.entries.size).toBe(1);
  });
});
