import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDailyLog,
  localDayKey,
  notificationSupport,
  notifyUser,
  requestNotificationPermission,
  showBrowserNotification,
} from '~/composables/ui/browserNotify';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';

// `Notification` de mentira: guarda o que foi criado e deixa escolher a permissão
const created: Array<{ title: string; options: any }> = [];
let permission: NotificationPermission = 'granted';
let requestResult: NotificationPermission = 'granted';
let throwOnCreate = false;

class FakeNotification {
  static get permission() {
    return permission;
  }
  static requestPermission = vi.fn(async () => {
    permission = requestResult;
    return requestResult;
  });
  constructor(title: string, options: any) {
    if (throwOnCreate) throw new Error('boom');
    created.push({ title, options });
  }
}

beforeEach(() => {
  created.length = 0;
  permission = 'granted';
  requestResult = 'granted';
  throwOnCreate = false;
  FakeNotification.requestPermission.mockClear();
  vi.stubGlobal('Notification', FakeNotification);
  window.localStorage.clear();
  clearNotices();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const notices = () => useNotices().notices.value.map((n) => n.text);

describe('suporte e permissão', () => {
  it('devolve a permissão atual', () => {
    expect(notificationSupport()).toBe('granted');
    permission = 'denied';
    expect(notificationSupport()).toBe('denied');
  });

  it('sem a API do navegador, diz que não há suporte', async () => {
    vi.unstubAllGlobals();
    delete (window as any).Notification;
    expect(notificationSupport()).toBe('unsupported');
    expect(await requestNotificationPermission()).toBe('unsupported');
  });

  it('pede a permissão ao navegador e devolve a resposta', async () => {
    permission = 'default';
    requestResult = 'denied';
    expect(await requestNotificationPermission()).toBe('denied');
    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1);
  });
});

describe('showBrowserNotification', () => {
  it('cria a notificação com título, corpo e tag', () => {
    expect(showBrowserNotification({ title: 'Prazo', body: 'Estudar vence hoje', tag: 't1' })).toBe(
      true,
    );
    expect(created).toEqual([{ title: 'Prazo', options: { body: 'Estudar vence hoje', tag: 't1' } }]);
  });

  it('não cria nada se estiver silenciada, sem permissão ou sem suporte', () => {
    expect(showBrowserNotification({ title: 'x', silenced: true })).toBe(false);
    permission = 'denied';
    expect(showBrowserNotification({ title: 'x' })).toBe(false);
    permission = 'default';
    expect(showBrowserNotification({ title: 'x' })).toBe(false);
    vi.unstubAllGlobals();
    delete (window as any).Notification;
    expect(showBrowserNotification({ title: 'x' })).toBe(false);
    expect(created).toEqual([]);
  });

  it('se o navegador recusar criar, devolve false em vez de lançar', () => {
    throwOnCreate = true;
    expect(showBrowserNotification({ title: 'x' })).toBe(false);
  });
});

describe('notifyUser', () => {
  it('usa o navegador quando há permissão, sem aviso no app', () => {
    expect(notifyUser({ title: 'Prazo', body: 'vence hoje' })).toBe('browser');
    expect(created).toHaveLength(1);
    expect(notices()).toEqual([]);
  });

  it('sem permissão, cai no aviso em pergaminho com título e corpo', () => {
    permission = 'denied';
    expect(notifyUser({ title: 'Prazo', body: 'vence hoje' })).toBe('app');
    expect(created).toEqual([]);
    expect(notices()).toEqual(['Prazo: vence hoje']);
  });

  it('só com título, o aviso é o título; o tipo do aviso pode ser escolhido', () => {
    permission = 'denied';
    notifyUser({ title: 'Volte ao foco', fallbackType: 'success' });
    expect(notices()).toEqual(['Volte ao foco']);
    expect(useNotices().notices.value[0]!.type).toBe('success');
  });

  it('se a criação falhar, também cai no aviso do app', () => {
    throwOnCreate = true;
    expect(notifyUser({ title: 'Prazo' })).toBe('app');
    expect(notices()).toEqual(['Prazo']);
  });

  it('silenciada, não mostra nada em lugar nenhum', () => {
    expect(notifyUser({ title: 'Prazo', silenced: true })).toBe('silenced');
    expect(created).toEqual([]);
    expect(notices()).toEqual([]);
  });
});

describe('localDayKey', () => {
  it('usa o dia do fuso local, com zeros à esquerda', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDayKey(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });
});

describe('createDailyLog', () => {
  const KEY = 'test:daily-log';

  it('lembra o que já foi avisado, inclusive depois de recriar o registro', () => {
    const log = createDailyLog(KEY);
    expect(log.has('a')).toBe(false);
    log.add('a');
    expect(log.has('a')).toBe(true);
    expect(createDailyLog(KEY).has('a')).toBe(true);
    expect(createDailyLog(KEY).has('b')).toBe(false);
  });

  it('não repete o mesmo id e guarda ids como texto', () => {
    const log = createDailyLog(KEY);
    log.add('a');
    log.add('a');
    log.add(7 as unknown as string);
    expect(JSON.parse(window.localStorage.getItem(KEY)!).ids).toEqual(['a', '7']);
    expect(log.has(7 as unknown as string)).toBe(true);
  });

  it('ao virar o dia o registro começa vazio', () => {
    let now = new Date(2026, 11, 3, 10, 0);
    const log = createDailyLog(KEY, () => now);
    log.add('a');
    expect(log.has('a')).toBe(true);
    now = new Date(2026, 11, 4, 0, 5);
    expect(log.has('a')).toBe(false);
    log.add('b');
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual({ date: '2026-12-04', ids: ['b'] });
  });

  it('o registro anda no dia local, não no UTC', () => {
    // 3/12 à noite no fuso local, que em UTC já é 4/12: não pode contar como outro dia
    const lateNight = () =>
      ({
        getFullYear: () => 2026,
        getMonth: () => 11,
        getDate: () => 3,
        toISOString: () => '2026-12-04T00:30:00.000Z',
      }) as unknown as Date;
    const log = createDailyLog(KEY, lateNight);
    log.add('a');
    expect(JSON.parse(window.localStorage.getItem(KEY)!).date).toBe('2026-12-03');
    expect(createDailyLog(KEY, lateNight).has('a')).toBe(true);
  });

  it('com o conteúdo guardado corrompido, começa vazio sem lançar', () => {
    window.localStorage.setItem(KEY, '{nao e json');
    const log = createDailyLog(KEY);
    expect(log.has('a')).toBe(false);
    log.add('a');
    expect(log.has('a')).toBe(true);
    // data de hoje, mas `ids` é um texto (e 'abc' contém 'a'): não pode ser lido como lista
    window.localStorage.setItem(KEY, JSON.stringify({ date: localDayKey(), ids: 'abc' }));
    expect(createDailyLog(KEY).has('a')).toBe(false);
  });

  it('com o localStorage bloqueado para gravar, não lança', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cheio');
    });
    expect(() => createDailyLog(KEY).add('a')).not.toThrow();
  });
});
