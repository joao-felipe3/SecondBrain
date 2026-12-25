// Fase 17B, item 1: lembrete com data e hora, na ficha, com o app aberto e no aviso do sistema.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import NoticeHost from '~/components/shared/NoticeHost.vue';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { resetPushNotificationsState, usePushNotifications } from '~/composables/usePushNotifications';
import { resetRemindersState, TIMED_LOG_KEY, useReminders } from '~/composables/useReminders';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import {
  reminderTitle,
  remindersToShow,
  suggestedReminder,
  whenText,
} from '~/composables/utils/taskReminder';
import TaskReminderField from '~/features/tasks/components/forms/TaskReminderField.vue';
import { useTaskStore } from '~/stores/task';
import { draftOwner } from '../mocks/taskDraft';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

const NOW = new Date(2026, 11, 16, 10, 0);
const MIN = 60_000;
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * MIN).toISOString();
const task = (reminder: unknown, over: Record<string, unknown> = {}): any => ({
  _id: 't1',
  name: 'Ligar para o dentista',
  status: 'todo',
  reminder,
  ...over,
});
let wrapper: VueWrapper | null = null;
const press = async (text: string) => {
  await wrapper!
    .findAll('button')
    .find((button) => button.text().includes(text))!
    .trigger('click');
  await flushPromises();
};

beforeEach(() => {
  setActivePinia(createPinia());
  http.apiRequest.mockReset().mockResolvedValue([]);
  resetSettingsState();
  resetPushNotificationsState();
  resetRemindersState(NOW.getTime());
  useSettings().settings.value = {} as any;
  window.localStorage.clear();
  clearNotices();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.useRealTimers();
});

describe('textos e escolha da hora', () => {
  it('na hora diz a hora; atrasado diz de quando era', () => {
    expect(reminderTitle(ago(1), NOW)).toBe('Lembrete · 09:59');
    expect(reminderTitle(ago(60), NOW)).toBe('Lembrete atrasado · era às 09:00');
    expect(reminderTitle(ago(24 * 60), NOW)).toBe('Lembrete atrasado · era ontem às 10:00');
    expect(reminderTitle(ago(4 * 24 * 60), NOW)).toBe('Lembrete atrasado · era 12/12 às 10:00');
    expect(whenText(ago(-60), NOW)).toBe('hoje às 11:00');
    expect(whenText(ago(-24 * 60), NOW)).toBe('amanhã às 10:00');
  });

  it('sugere as 9h do dia do prazo ou, sem prazo, daqui a pelo menos uma hora', () => {
    expect(suggestedReminder({ deadline: new Date(2026, 11, 20, 12) }, NOW)).toEqual(
      new Date(2026, 11, 20, 9),
    );
    expect(suggestedReminder({}, NOW)).toEqual(new Date(2026, 11, 16, 11));
    expect(suggestedReminder({}, new Date(2026, 11, 16, 23, 20))).toEqual(new Date(2026, 11, 17, 1));
  });
});

describe('quais o app mostra', () => {
  const shown = (one: any, pushHere = false) => remindersToShow([one], NOW, pushHere).length === 1;

  it('os que deram a hora, de tarefas por fazer', () => {
    expect(shown(task({ at: ago(1) }))).toBe(true);
    expect(shown(task({ at: ago(-1) }))).toBe(false);
    expect(shown(task(undefined))).toBe(false);
    expect(shown(task({ at: ago(1) }, { isConcluded: true, status: 'done' }))).toBe(false);
    expect(shown(task({ at: ago(1) }, { shelf: 'archived' }))).toBe(false);
    expect(shown(task({ at: ago(1) }, { shelf: 'waiting' }))).toBe(true);
  });

  it('não repete horas depois o que já tocou em outro aparelho', () => {
    expect(shown(task({ at: ago(120), firedAt: ago(120), sent: true }))).toBe(false);
    expect(shown(task({ at: ago(120), firedAt: ago(120) }))).toBe(true);
    expect(shown(task({ at: ago(1), firedAt: ago(1), sent: true }))).toBe(true);
  });

  it('com Web Push neste aparelho, só o que não chegou por lá', () => {
    expect(shown(task({ at: ago(1) }), true)).toBe(false);
    expect(shown(task({ at: ago(1), firedAt: ago(1), sent: true }), true)).toBe(false);
    expect(shown(task({ at: ago(1), firedAt: ago(1) }), true)).toBe(true);
  });
});

describe('com o app aberto', () => {
  const texts = () => useNotices().notices.value.map((notice) => notice.text);

  it('avisa uma vez, também depois de recarregar, e de novo se a hora mudar', () => {
    const store = useTaskStore();
    store.tasks = [task({ at: ago(1) })];
    expect(useReminders().checkTimed(NOW)).toBe(1);
    expect(texts()).toEqual(['Lembrete · 09:59\nLigar para o dentista']);
    resetRemindersState(NOW.getTime());
    expect(useReminders().checkTimed(NOW)).toBe(0);
    store.tasks = [task({ at: ago(0) })];
    expect(useReminders().checkTimed(NOW)).toBe(1);
  });

  it('respondido em outro lugar, o pergaminho sai da tela', () => {
    const store = useTaskStore();
    store.tasks = [task({ at: ago(1) })];
    useReminders().checkTimed(NOW);
    useReminders().checkTimed(NOW);
    expect(texts()).toHaveLength(1);
    store.tasks = [task({ at: ago(1) }, { isConcluded: true, status: 'done' })];
    useReminders().checkTimed(NOW);
    expect(texts()).toEqual([]);
  });

  it('no modo privado não diz a tarefa', () => {
    useSettings().settings.value = { privateMode: true } as any;
    useTaskStore().tasks = [task({ at: ago(1) })];
    useReminders().checkTimed(NOW);
    expect(texts()).toEqual(['Lembrete · 09:59\nVocê marcou um lembrete.']);
  });

  it('com tudo silenciado espera, sem gastar o aviso', () => {
    useSettings().settings.value = { silenceNotifications: true } as any;
    useTaskStore().tasks = [task({ at: ago(1) })];
    expect(useReminders().checkTimed(NOW)).toBe(0);
    expect(window.localStorage.getItem(TIMED_LOG_KEY)).toBeNull();
  });

  it('com Web Push ligado neste aparelho, deixa para o aviso do sistema', () => {
    useSettings().settings.value = { pushNotificationsEnabled: true } as any;
    usePushNotifications().subscribed.value = true;
    useTaskStore().tasks = [task({ at: ago(1) })];
    expect(useReminders().checkTimed(NOW)).toBe(0);
  });

  it('o pergaminho traz "Concluir" e "Adiar 1 h"', async () => {
    const store = useTaskStore();
    const conclude = vi.spyOn(store, 'concludeTask').mockResolvedValue(null as any);
    store.tasks = [task({ at: ago(1) })];
    wrapper = mount(NoticeHost);
    useReminders().checkTimed(NOW);
    await flushPromises();
    http.apiRequest.mockResolvedValue(task({ at: ago(-60) }));
    await press('Adiar 1 h');
    expect(http.apiRequest).toHaveBeenCalledWith('/reminders/t1/snooze', { method: 'POST' });
    expect(store.tasks[0]!.reminder!.at).toBe(ago(-60));
    expect(texts()).toEqual(['Lembro de novo hoje às 11:00.']);

    clearNotices();
    store.tasks = [task({ at: ago(0) })];
    useReminders().checkTimed(NOW);
    await flushPromises();
    await press('Concluir');
    expect(conclude).toHaveBeenCalledWith('t1');
    expect(texts()).toEqual([]);
  });
});

describe('na ficha', () => {
  const open = (draft: any) => {
    const { task: shown, provide } = draftOwner(draft);
    wrapper = mount(TaskReminderField, { props: { task: shown }, global: { provide } });
  };
  const field = (name: string) => wrapper!.get<HTMLInputElement>(`[aria-label="${name}"]`);

  it('marca dia e hora no rascunho, sem tocar no prazo, e diz que toca no silêncio', async () => {
    const draft = task(undefined, { deadline: '2026-12-20T15:00:00.000Z' });
    open(draft);
    await press('Me lembrar');
    expect(field('Hora do lembrete').element.value).toBe('09:00');
    await field('Dia do lembrete').setValue('2026-12-18');
    await field('Hora do lembrete').setValue('14:30');
    expect(draft.remindAt).toBe(new Date(2026, 11, 18, 14, 30).toISOString());
    expect(draft.deadline).toBe('2026-12-20T15:00:00.000Z');
    expect(wrapper!.text()).toContain('Toca mesmo no seu horário de silêncio.');
    expect(wrapper!.text()).toContain('Com o app fechado, só chega se');
    await field('Dia do lembrete').setValue('2026-12-15');
    expect(wrapper!.text()).toContain('Essa hora já passou');
  });

  it('"Tirar" apaga no servidor o que havia, e desfaz o que ainda não foi salvo', async () => {
    const draft = task({ at: ago(-60) });
    open(draft);
    await press('Tirar');
    expect(draft.remindAt).toBeNull();
    expect(wrapper!.text()).toContain('Me lembrar');
    await press('Me lembrar');
    delete draft.reminder;
    wrapper!.unmount();
    open(draft);
    await press('Tirar');
    expect(draft.remindAt).toBeUndefined();
  });

  it('quando a hora chegou, traz os dois botões', async () => {
    const draft = task({ at: ago(1) });
    const store = useTaskStore();
    store.tasks = [task({ at: ago(1) })];
    const conclude = vi.spyOn(store, 'concludeTask').mockResolvedValue({ _id: 't1' } as any);
    open(draft);
    http.apiRequest.mockRejectedValueOnce(new Error('sem rede'));
    await press('Adiar 1 h');
    expect(useNotices().notices.value.at(-1)!.type).toBe('error');
    expect(wrapper!.text()).toContain('Lembrete · 09:59');
    await press('Concluir');
    expect(conclude).toHaveBeenCalledWith('t1');
    expect(wrapper!.emitted('close')).toHaveLength(1);
    http.apiRequest.mockResolvedValue(task({ at: ago(-60) }));
    await press('Adiar 1 h');
    expect(draft.reminder.at).toBe(ago(-60));
    expect(wrapper!.text()).not.toContain('Concluir');
  });

  it('concluída, não oferece', () => {
    open(task(undefined, { isConcluded: true, status: 'done' }));
    expect(wrapper!.find('section').exists()).toBe(false);
  });
});

describe('o aviso do sistema (sw.js)', () => {
  const data = { url: '/tasks?taskId=t1', reminderKey: 'a-chave', at: 1 };
  function load(answer: () => Promise<unknown>) {
    const on: Record<string, (event: any) => void> = {};
    const page = { postMessage: vi.fn(), focus: vi.fn(), navigate: vi.fn() };
    const show = vi.fn(async (..._args: any[]) => undefined);
    const self = {
      addEventListener: (type: string, listen: any) => (on[type] = listen),
      registration: { showNotification: show },
      clients: { matchAll: async () => [page], openWindow: vi.fn() },
    };
    const fetch = vi.fn(answer);
    const code = readFileSync(resolve(__dirname, '../../public/sw.js'), 'utf-8');
    new Function('self', 'caches', 'fetch', code)(self, {}, fetch);
    const run = async (type: string, event: object) => {
      let work: Promise<unknown> | undefined;
      on[type]!({ ...event, waitUntil: (p: Promise<unknown>) => (work = p) });
      await work;
    };
    const click = (action: string) =>
      run('notificationclick', { action, notification: { tag: 'r', data, close: vi.fn() } });
    const push = (payload: object) => run('push', { data: { json: () => payload } });
    return { page, show, fetch, click, push };
  }
  const ok = async () => ({ ok: true });

  it('só o lembrete tem os botões', async () => {
    const { push, show } = load(ok);
    await push({ title: 'Lembrete · 14:00', data });
    expect(show.mock.calls[0]![1].actions.map((a: any) => a.action)).toEqual(['done', 'snooze']);
    await push({ title: 'Prazo', data: { url: '/' } });
    expect(show.mock.calls[1]![1].actions).toBeUndefined();
  });

  it('o botão responde com a chave, sem abrir o app; tocar no aviso abre a tarefa', async () => {
    const { click, fetch, page, show } = load(ok);
    await click('snooze');
    const [url, options] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/reminders/actions');
    expect(JSON.parse(String(options.body))).toEqual({ key: 'a-chave', action: 'snooze' });
    expect(page.navigate).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
    await click('');
    expect(page.navigate).toHaveBeenCalledWith('/tasks?taskId=t1');
  });

  it.each([
    ['sem rede', () => Promise.reject(new Error('x')), 'Não deu para responder daqui'],
    ['já usada', async () => ({ ok: false, status: 410 }), 'Este aviso já foi respondido'],
    ['passo aberto', async () => ({ ok: false, status: 409 }), 'Ainda faltam passos do checklist'],
  ])('%s: avisa e leva à tarefa', async (_what, answer, title) => {
    const { click, show } = load(answer);
    await click('done');
    expect(show).toHaveBeenCalledWith(title, expect.objectContaining({ data: { url: data.url } }));
  });
});
