// Fase 17, item 45: a tela diz por que os avisos não ativam, e "Enviar teste" confere a chegada neste aparelho.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import PushSettingsSection from '~/features/settings/components/PushSettingsSection.vue';
import { resetPushNotificationsState, usePushNotifications } from '~/composables/usePushNotifications';
import { useSettings } from '~/composables/useSettings';
import { ApiError } from '~/composables/api/http';
import { PUSH_PROBLEMS, type PushProblem } from '~/composables/utils/pushText';

const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: api.request,
}));

const KEY = 'AQID'; // bytes 1, 2, 3
const NEW_KEY_BYTES = [1, 2, 3];
const server = { configured: true, test: { sent: true } as Record<string, unknown>, up: true };
const calls = () => api.request.mock.calls.map(([path, o]) => `${o.method} ${path}`);

/** O navegador: permissão, inscrição e mensagens do service worker. */
const browser = {
  permission: 'default' as NotificationPermission,
  answer: 'granted' as NotificationPermission,
  sub: null as any,
  failWith: null as string | null,
};
const listeners = new Set<(event: any) => void>();
const makeSub = (endpoint: string, key: number[]) => ({
  endpoint,
  options: { applicationServerKey: new Uint8Array(key).buffer },
  toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
  unsubscribe: vi.fn(async () => {
    browser.sub = null;
    return true;
  }),
});
const registration = {
  pushManager: {
    getSubscription: async () => browser.sub,
    subscribe: async () => {
      if (browser.failWith) throw Object.assign(new Error('x'), { name: browser.failWith });
      browser.sub ??= makeSub('https://push.test/novo', NEW_KEY_BYTES);
      return browser.sub;
    },
  },
};
const shown = (tag = 'push-test') =>
  listeners.forEach((listen) => listen({ data: { type: 'push-shown', tag } }));

let wrapper: VueWrapper | null = null;
const VCheckbox = {
  props: ['modelValue', 'label', 'hint', 'disabled'],
  emits: ['update:modelValue'],
  template: `<label><input type="checkbox" :checked="modelValue" :disabled="disabled" @change="$emit('update:modelValue', $event.target.checked)" />{{ label }} {{ hint }}</label>`,
};
/** O rascunho que o diálogo salva. */
let draft: any;
async function open(enabled: boolean, over: object = {}) {
  draft = reactive({
    silenceNotifications: false,
    pushNotificationsEnabled: enabled,
    notifySessionEnd: true,
    notifyAnchors: 'with-tasks',
    notifyVigil: true,
    monitoringEnabled: true,
    quietHoursUseRoutineSleep: true,
    quietHoursStart: 1320,
    quietHoursEnd: 420,
    ...over,
  });
  wrapper = mount(PushSettingsSection, {
    props: { accent: '#d4a537', settings: draft },
    global: { stubs: { 'v-checkbox': VCheckbox } },
  });
  await flushPromises();
  return wrapper;
}
const option = (label = 'Avisar também com o app fechado') =>
  wrapper!
    .findAll('label')
    .find((one) => one.text().startsWith(label))!
    .find<HTMLInputElement | HTMLSelectElement>('input, select');
const toggle = async (on: boolean) => {
  await option().setValue(on);
  await flushPromises();
};
const isOn = () => (option().element as HTMLInputElement).checked;
const text = () => (wrapper!.find('.push-text').exists() ? wrapper!.find('.push-text').text() : '');
const button = () => wrapper!.find('.push-btn');

beforeEach(() => {
  Object.assign(server, { configured: true, test: { sent: true }, up: true });
  Object.assign(browser, { permission: 'default', answer: 'granted', sub: null, failWith: null });
  listeners.clear();
  api.request.mockReset();
  api.request.mockImplementation(async (path: string) => {
    if (!server.up) throw new ApiError('caiu', 0, null);
    if (path.endsWith('/vapid-key'))
      return { publicKey: server.configured ? KEY : null, configured: server.configured };
    return path.endsWith('/test') ? server.test : { ok: true };
  });
  vi.stubGlobal('Notification', {
    get permission() {
      return browser.permission;
    },
    requestPermission: async () => (browser.permission = browser.answer),
  });
  vi.stubGlobal('navigator', {
    userAgent: 'teste',
    serviceWorker: {
      register: async () => registration,
      getRegistration: async () => registration,
      ready: Promise.resolve(registration),
      addEventListener: (_: string, listen: any) => listeners.add(listen),
      removeEventListener: (_: string, listen: any) => listeners.delete(listen),
    },
  });
  usePushNotifications().supported.value = true;
  resetPushNotificationsState();
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ativar', () => {
  it('desligado não mostra nada; ligar inscreve o aparelho e oferece o teste', async () => {
    await open(false);
    expect(text()).toBe('');
    await toggle(true);
    expect(isOn()).toBe(true);
    expect(text()).toBe('Este aparelho recebe os avisos.');
    expect(button().text()).toBe('Enviar teste');
    expect(calls()).toContain('POST /notifications/push/subscribe/default-user');
  });

  it.each<[PushProblem, () => unknown]>([
    ['denied', () => (browser.answer = 'denied')],
    ['dismissed', () => (browser.answer = 'default')],
    ['vapid-not-configured', () => (server.configured = false)],
    ['server', () => (server.up = false)],
    ['push-service', () => (browser.failWith = 'AbortError')],
    ['sw-failed', () => (browser.failWith = 'InvalidStateError')],
  ])('mostra o motivo "%s" e não deixa a opção marcada', async (reason, prepare) => {
    prepare();
    await open(false);
    await toggle(true);
    expect(text()).toBe(PUSH_PROBLEMS[reason]);
    expect(isOn()).toBe(false);
  });

  it('desiste quando o serviço de avisos não responde nunca', async () => {
    vi.useFakeTimers();
    const { subscribe } = registration.pushManager;
    registration.pushManager.subscribe = () => new Promise(() => undefined);
    const result = usePushNotifications().enablePushNotifications();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await result).toMatchObject({ ok: false, reason: 'push-service' });
    registration.pushManager.subscribe = subscribe;
  });

  it('lembra de salvar enquanto a opção não está salva', async () => {
    const { settings } = useSettings();
    settings.value = { pushNotificationsEnabled: false } as any;
    await open(false);
    await toggle(true);
    expect(text()).toContain('Toque em Salvar');
    settings.value = { pushNotificationsEnabled: true } as any;
    await flushPromises();
    expect(text()).toBe('Este aparelho recebe os avisos.');
    settings.value = null;
  });

  it('já ligado na conta, este aparelho ainda pode ser ativado', async () => {
    await open(true);
    expect(text()).toContain('ainda não recebe');
    expect(button().text()).toBe('Ativar neste aparelho');
    browser.answer = 'denied';
    await button().trigger('click');
    await flushPromises();
    expect(text()).toBe(PUSH_PROBLEMS.denied);
    expect(isOn()).toBe(true); // os outros aparelhos continuam recebendo
    expect(button().text()).toBe('Tentar de novo');
  });

  it('explica o endereço sem https e o iPhone sem o app instalado', async () => {
    const push = usePushNotifications();
    push.supported.value = false;
    vi.stubGlobal('isSecureContext', false);
    expect(await push.enablePushNotifications()).toMatchObject({ ok: false, reason: 'insecure' });
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', { userAgent: 'iPhone' });
    expect(await push.enablePushNotifications()).toMatchObject({ reason: 'ios-not-installed' });
  });

  it('com chaves novas no servidor, troca a inscrição antiga', async () => {
    const old = makeSub('https://push.test/velho', [9]);
    browser.sub = old;
    expect(await usePushNotifications().enablePushNotifications()).toEqual({ ok: true });
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(browser.sub.endpoint).toBe('https://push.test/novo');
    expect(calls()).toContain('DELETE /notifications/push/subscribe');
  });
});

describe('enviar teste', () => {
  const startTest = async () => {
    browser.permission = 'granted';
    browser.sub = makeSub('https://push.test/1', NEW_KEY_BYTES);
    await open(true);
    await button().trigger('click');
    await flushPromises();
  };

  it('vai só para este aparelho e confirma quando chega', async () => {
    server.test = { sent: true, held: 'quiet-hours' };
    await startTest();
    expect(api.request).toHaveBeenLastCalledWith('/notifications/push/test', {
      method: 'POST',
      body: { endpoint: 'https://push.test/1' },
    });
    expect(text()).toContain('Esperando');
    shown('pomodoro');
    await flushPromises();
    expect(text()).toContain('Esperando');
    shown();
    await flushPromises();
    expect(text()).toContain('O teste chegou');
    expect(text()).toContain('horário de silêncio');
    expect(listeners.size).toBe(0);
  });

  it('diz quando o envio saiu e nada chegou', async () => {
    vi.useFakeTimers();
    await startTest();
    await vi.advanceTimersByTimeAsync(12_000);
    expect(text()).toContain('não chegou ainda');
  });

  it('inscrição que não vale mais: explica e oferece ativar de novo', async () => {
    server.test = { sent: false, reason: 'expired' };
    await startTest();
    expect(text()).toBe(PUSH_PROBLEMS.expired);
    expect(button().text()).toBe('Tentar de novo');
  });
});

describe('o que chega com o app fechado', () => {
  const labels = () =>
    wrapper!.findAll('label').map((label) => label.text().split(' ').slice(0, 2).join(' '));

  it('as escolhas aparecem com os avisos ligados e ficam no rascunho', async () => {
    await open(false);
    expect(wrapper!.findAll('label')).toHaveLength(1);
    await toggle(true);
    expect(labels()).toEqual([
      'Avisar também',
      'Fim do',
      'Começo das',
      'Lembretes da',
      'Vigília e',
      'Silêncio durante',
    ]);
    await option('Fim do foco').setValue(false);
    await option('Começo das âncoras').setValue('all');
    await option('Vigília e Guardião').setValue(false);
    expect(draft).toMatchObject({ notifySessionEnd: false, notifyAnchors: 'all', notifyVigil: false });
  });

  it('sem a Vigília, diz que é preciso ligá-la; com tudo silenciado, nada responde', async () => {
    await open(true, { monitoringEnabled: false });
    expect(option('Vigília e Guardião').element.disabled).toBe(true);
    expect(wrapper!.text()).toContain('Ligue a Vigília para receber estes avisos.');
    draft.silenceNotifications = true;
    await flushPromises();
    expect(wrapper!.findAll('input, select').every((one) => (one.element as any).disabled)).toBe(true);
  });
});

describe('service worker', () => {
  function load() {
    const on: Record<string, (event: any) => void> = {};
    const page = { postMessage: vi.fn(), focus: vi.fn(), navigate: vi.fn(), focused: false };
    const self = {
      addEventListener: (type: string, listen: any) => (on[type] = listen),
      registration: { showNotification: vi.fn(async (..._: any[]) => undefined) },
      clients: { matchAll: async () => [page], openWindow: vi.fn() },
    };
    const code = readFileSync(resolve(__dirname, '../../public/sw.js'), 'utf-8');
    new Function('self', 'caches', code)(self, {});
    const push = async (payload: object) => {
      let work: Promise<unknown> | undefined;
      on.push!({ data: { json: () => payload }, waitUntil: (p: Promise<unknown>) => (work = p) });
      await work;
    };
    return { on, page, self, push };
  }

  it('conta às telas abertas o que mostrou, e só toca de novo quando o aviso pede', async () => {
    const { page, push, self } = load();
    await push({ title: 'Prazo', tag: 'threat' });
    expect(page.postMessage).toHaveBeenLastCalledWith({ type: 'push-shown', tag: 'threat' });
    await push({ title: 'Teste', tag: 'push-test', renotify: true });
    expect(page.postMessage).toHaveBeenLastCalledWith({ type: 'push-shown', tag: 'push-test' });
    const options = self.registration.showNotification.mock.calls.map((call: any[]) => call[1]);
    expect(options.map((o) => o.renotify)).toEqual([false, true]);
  });

  it('com o app na frente, o aviso que já tem cartão na tela não se repete', async () => {
    const { page, push, self } = load();
    page.focused = true;
    await push({ title: 'Beber água', tag: 'vigil-1', data: { card: true } });
    expect(self.registration.showNotification).not.toHaveBeenCalled();
    await push({ title: 'Pomodoro completo', tag: 'pomodoro', data: { stay: true } });
    page.focused = false;
    await push({ title: 'Beber água', tag: 'vigil-1', data: { card: true } });
    const shown = self.registration.showNotification.mock.calls.map(([title]: any[]) => title);
    expect(shown).toEqual(['Pomodoro completo', 'Beber água']);
  });

  it('os botões respondem ao servidor ou, para mexer no relógio, chamam o app', async () => {
    const { on, page, self, push } = load();
    const request = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', request);
    const tap = async (action: string, data: object) => {
      on.notificationclick!({
        action,
        notification: { tag: 'pomodoro', data, close: () => undefined },
        waitUntil: () => undefined,
      });
      await flushPromises();
    };
    const buttons = [{ action: 'done', title: 'Concluí' }];
    await push({ title: 'Pomodoro completo', tag: 'pomodoro', data: { buttons } });
    expect(self.registration.showNotification.mock.calls[0]![1].actions).toEqual(buttons);

    await tap('done', { actionKey: 'chave', url: '/' });
    expect(request).toHaveBeenCalledWith(
      '/api/notice-actions',
      expect.objectContaining({ body: JSON.stringify({ key: 'chave', action: 'done' }) }),
    );
    expect(page.postMessage).toHaveBeenCalledTimes(1);

    const timer = { kind: 'focus', taskId: 't1' };
    await tap('more10', { actionKey: 'chave', at: 123, timer });
    expect(page.postMessage).toHaveBeenLastCalledWith({
      type: 'notice-action',
      action: 'more10',
      at: 123,
      taskId: 't1',
    });
    expect(page.focus).toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);

    self.clients.matchAll = async () => [];
    await tap('pause', { at: 456 });
    expect(self.clients.openWindow).toHaveBeenCalledWith('/?notice=pause&at=456&task=');
    vi.unstubAllGlobals();
  });

  it('tocar no teste ou no fim do foco não tira a pessoa da sala em que ela está', async () => {
    const { on, page } = load();
    const click = async (tag: string, data = {}) => {
      on.notificationclick!({
        notification: { tag, data, close: () => undefined },
        waitUntil: () => undefined,
      });
      await flushPromises();
    };
    await click('push-test');
    expect(page.focus).not.toHaveBeenCalled();
    await click('pomodoro', { url: '/', stay: true });
    expect(page.focus).toHaveBeenCalledTimes(1);
    expect(page.navigate).not.toHaveBeenCalled();
    await click('threat');
    expect(page.navigate).toHaveBeenCalledWith('/');
  });
});
