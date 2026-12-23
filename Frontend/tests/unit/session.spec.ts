import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '~/composables/api/http';
import { sessionLocked, unlockSession } from '~/composables/api/session';
import {
  disconnectCombatSocket,
  setCombatSocketFactory,
  useCombatSocket,
} from '~/composables/useCombatSocket';
import LoginGate from '~/features/session/components/LoginGate.vue';
import LogoutButton from '~/features/session/components/LogoutButton.vue';

const REFUSED = 'Não foi possível entrar.';

/** Servidor de mentira: sem sessão, tudo o que não é de entrada responde 401. */
function fakeServer(password = 'certa') {
  const state = { authenticated: false, keepsCookie: true, required: true };
  const calls: string[] = [];
  const fail = (statusCode: number, message: string) =>
    Object.assign(new Error(message), { statusCode, data: { message } });
  const fetchMock = vi.fn(
    async (url: string, options: { method: string; body?: { password?: string } }) => {
      const path = url.replace('http://localhost:3000', '');
      calls.push(`${options.method} ${path}`);
      if (path === '/auth/me') return { required: state.required, authenticated: state.authenticated };
      if (path === '/auth/login') {
        if (options.body?.password !== password) throw fail(401, REFUSED);
        state.authenticated = state.keepsCookie;
        return undefined;
      }
      if (!state.authenticated) throw fail(401, 'Entre para continuar.');
      return { saved: options.body ?? null };
    },
  );
  vi.stubGlobal('$fetch', fetchMock);
  return { state, calls, fetchMock };
}

const mountGate = () =>
  mount(LoginGate, {
    global: {
      stubs: {
        'v-dialog': { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' },
      },
    },
  });

async function type(wrapper: ReturnType<typeof mountGate>, password: string) {
  await wrapper.get('#gate-password').setValue(password);
  await wrapper.get('form').trigger('submit');
  await flushPromises();
}

describe('sessão do dono (ADR-025)', () => {
  beforeEach(() => unlockSession());
  afterEach(() => {
    unlockSession();
    vi.unstubAllGlobals();
  });

  it('gravação recusada espera a senha e é refeita com o mesmo conteúdo', async () => {
    const { calls } = fakeServer();
    const gate = mountGate();
    expect(gate.find('form').exists()).toBe(false);

    const saving = apiRequest('/tasks', { method: 'POST', body: { name: 'rascunho' } });
    await flushPromises();
    expect(sessionLocked.value).toBe(true);

    await type(gate, 'errada');
    expect(gate.get('[role="alert"]').text()).toBe(REFUSED);

    await type(gate, 'certa');
    await expect(saving).resolves.toEqual({ saved: { name: 'rascunho' } });
    expect(gate.find('form').exists()).toBe(false);
    expect(calls.filter((call) => call === 'POST /tasks')).toHaveLength(2);
    gate.unmount();
  });

  it('com a tela aberta, a mesma leitura repetida vira um pedido só', async () => {
    const { calls } = fakeServer();
    const gate = mountGate();
    const first = apiRequest('/tasks');
    await flushPromises();
    const polls = Array.from({ length: 20 }, () => apiRequest('/combat/state'));
    await flushPromises();
    expect(calls).toEqual(['GET /tasks']);

    await type(gate, 'certa');
    await Promise.all([first, ...polls]);
    expect(calls.filter((call) => call === 'GET /combat/state')).toHaveLength(1);
    gate.unmount();
  });

  it('pedido cancelado enquanto espera não é refeito', async () => {
    const { calls } = fakeServer();
    const controller = new AbortController();
    const request = apiRequest('/search', { signal: controller.signal }).catch((error) => error);
    await flushPromises();
    controller.abort();
    expect(await request).toMatchObject({ name: 'ApiError', aborted: true });
    unlockSession();
    await flushPromises();
    expect(calls).toEqual(['GET /search']);
  });

  it('sem o cookie guardado, avisa em vez de entrar e cair de novo', async () => {
    const { state } = fakeServer();
    state.keepsCookie = false;
    const gate = mountGate();
    const reading = apiRequest('/tasks');
    await flushPromises();
    await type(gate, 'certa');
    expect(gate.get('[role="alert"]').text()).toContain('cookies');
    expect(sessionLocked.value).toBe(true);
    state.authenticated = true;
    unlockSession();
    await reading;
    gate.unmount();
  });

  it('quem entrou por outra aba é liberado ao voltar para esta', async () => {
    const { state } = fakeServer();
    const gate = mountGate();
    const reading = apiRequest('/tasks');
    await flushPromises();
    state.authenticated = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await expect(reading).resolves.toEqual({ saved: null });
    gate.unmount();
  });

  it('o cookie vai em todo pedido, inclusive no de arquivo', async () => {
    const { state, fetchMock } = fakeServer();
    state.authenticated = true;
    await apiRequest('/tasks');
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ credentials: 'include' });
    await apiRequest('/song', { responseType: 'arrayBuffer' });
    expect(fetchMock.mock.calls[1]![1]).toMatchObject({
      credentials: 'include',
      responseType: 'arrayBuffer',
    });
  });

  it('socket recusado pede a senha e reconecta depois dela', async () => {
    const { state } = fakeServer();
    setActivePinia(createPinia());
    const handlers = new Map<string, (arg: unknown) => void>();
    const socket = {
      connected: false,
      on: (event: string, handler: (arg: unknown) => void) => handlers.set(event, handler),
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const factory = vi.fn(() => socket as never);
    setCombatSocketFactory(factory);
    useCombatSocket().connect();
    expect(factory.mock.calls[0]).toMatchObject([expect.any(String), { withCredentials: true }]);

    // servidor fora do ar não é falta de sessão
    handlers.get('connect_error')!(new Error('websocket error'));
    expect(sessionLocked.value).toBe(false);

    handlers.get('connect_error')!(new Error('unauthorized'));
    expect(sessionLocked.value).toBe(true);
    expect(socket.connect).not.toHaveBeenCalled();
    state.authenticated = true;
    unlockSession();
    await flushPromises();
    expect(socket.connect).toHaveBeenCalledTimes(1);

    handlers.get('disconnect')!('io server disconnect');
    expect(socket.connect).toHaveBeenCalledTimes(2);
    handlers.get('disconnect')!('transport close');
    expect(socket.connect).toHaveBeenCalledTimes(2);
    disconnectCombatSocket();
    setCombatSocketFactory(null);
  });

  it('"Sair do app" só aparece quando a sessão é exigida', async () => {
    const { state } = fakeServer();
    state.authenticated = true;
    const required = mount(LogoutButton);
    await flushPromises();
    expect(required.find('button').exists()).toBe(true);
    state.required = false;
    const local = mount(LogoutButton);
    await flushPromises();
    expect(local.find('button').exists()).toBe(false);
  });
});
