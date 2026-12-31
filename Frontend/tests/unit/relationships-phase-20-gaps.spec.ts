import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRoomDraft } from '~/composables/useRoomDraft';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';
import { readPhoto } from '~/features/relationships/photo.util';

const mockFetch = vi.fn();
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => ({ fetch: mockFetch }) }));
enableAutoUnmount(afterEach);

const NO_ALERT = { triggered: false, message: '', resources: [] };
const NOW = '2026-05-11T15:00:00.000Z';
const status = {
  initialized: true,
  unlocked: true,
  paused: false,
  autoLockMinutes: 10,
  discreteNotifications: true,
  biometricEnabled: false,
};
const person = {
  id: 'p1',
  role: 'partner',
  isPrimaryPartner: true,
  displayName: 'Marina',
  nickname: '',
  essentials: { sizes: [], allergies: [], favorites: [], supportStyle: '' },
  circle: [],
  goals: [],
};

/** Respostas por "MÉTODO caminho", sem a busca; uma função pode falhar. */
type Replies = Record<string, unknown>;
let replies: Replies;

async function openRoom(extra: Replies = {}, tab?: string) {
  replies = {
    'GET /relationships/vault/status': status,
    'POST /relationships/vault/unlock': { vaultToken: 'tok', status },
    'POST /relationships/vault/lock': {},
    'GET /relationships/people': [person],
    ...extra,
  };
  const wrapper = mount(PrivateRoomView, {
    attachTo: document.body,
    global: { stubs: { NuxtLink: { template: '<a><slot /></a>' } } },
  });
  await flushPromises();
  await unlock(wrapper);
  if (tab) {
    await wrapper
      .findAll('[role="tab"]')
      .find((b) => b.text().includes(tab))!
      .trigger('click');
  }
  return wrapper;
}

type Room = ReturnType<typeof mount>;
async function unlock(wrapper: Room) {
  await wrapper.find('input[type="password"]').setValue('senha');
  await wrapper.find('form').trigger('submit');
  await flushPromises();
}

const calls = (key: string) =>
  mockFetch.mock.calls.filter(([url, o]) => `${o?.method ?? 'GET'} ${url.split('?')[0]}` === key);
const bodyOf = (key: string) => calls(key).at(-1)?.[1]?.body;

function hide(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('Quarto: correções da Fase 20', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    useRoomDraft().take();
    mockFetch.mockReset().mockImplementation(async (url: string, opts?: { method?: string }) => {
      const reply = replies[`${opts?.method ?? 'GET'} ${url.split('?')[0]}`];
      if (typeof reply === 'function') return reply();
      return reply ?? [];
    });
  });

  afterEach(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('se não salvou, o texto continua na tela; se salvou, limpa', async () => {
    let fails = true;
    const wrapper = await openRoom({
      'POST /relationships/notes': () => {
        if (fails) throw new Error('Sem conexão.');
        return { note: { id: 'n1', text: 'x', inInbox: true }, safetyNotice: NO_ALERT };
      },
    });
    const field = wrapper.find<HTMLInputElement>('[data-input="quick-capture-text"]');
    await field.setValue('Ama peônias');
    await field.trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Sem conexão.');
    expect(field.element.value).toBe('Ama peônias');
    fails = false;
    await field.trigger('submit');
    await flushPromises();
    expect(field.element.value).toBe('');
  });

  it('chega da captura de fora com o texto e o cursor no lugar', async () => {
    useRoomDraft().carry(' Ela adorou o café ');
    const wrapper = await openRoom();
    const field = wrapper.find<HTMLInputElement>('[data-input="quick-capture-text"]');
    expect(field.element.value).toBe('Ela adorou o café');
    expect(document.activeElement).toBe(field.element);
  });

  it('o código novo espera a pessoa anotar, mesmo se o Quarto trancar, e só aparece aberto', async () => {
    const wrapper = await openRoom(
      { 'POST /relationships/vault/recovery-code': { recoveryCode: 'NOVO-CODE' } },
      'Privacidade',
    );
    await wrapper.find('[data-action="renew-recovery"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-recovery-code]').text()).toBe('NOVO-CODE');
    hide(true);
    hide(false);
    await flushPromises();
    expect(wrapper.text()).not.toContain('NOVO-CODE');
    await unlock(wrapper);
    expect(wrapper.find('[data-recovery-code]').text()).toBe('NOVO-CODE');
  });

  it('escrever adia o bloqueio aqui e no servidor; parar tranca', async () => {
    const wrapper = await openRoom();
    const field = wrapper.find('[data-input="quick-capture-text"]');
    const before = calls('GET /relationships/vault/status').length;
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(4 * 60_000);
      await field.setValue(`linha ${i}`);
    }
    expect(calls('POST /relationships/vault/lock')).toHaveLength(0);
    expect(calls('GET /relationships/vault/status').length).toBeGreaterThan(before + 3);
    vi.advanceTimersByTime(10 * 60_000);
    await flushPromises();
    expect(calls('POST /relationships/vault/lock')).toHaveLength(1);
  });

  it('escolher a foto não tranca; ficar longe tranca', async () => {
    const wrapper = await openRoom({}, 'Diário & Reflexões');
    await wrapper.find('[data-input="moment-photo"]').trigger('click');
    vi.advanceTimersByTime(500);
    hide(true);
    vi.advanceTimersByTime(60_000);
    hide(false);
    vi.advanceTimersByTime(3 * 60_000);
    expect(calls('POST /relationships/vault/lock')).toHaveLength(0);
    hide(true);
    expect(calls('POST /relationships/vault/lock')).toHaveLength(1);
  });

  it('no app do celular, exportar pergunta onde salvar e só diz que salvou se salvou', async () => {
    const save = vi.fn().mockRejectedValueOnce({ code: 'CANCELLED' }).mockResolvedValue(undefined);
    vi.stubGlobal('Capacitor', { Plugins: { Files: { save } } });
    const album = { fileName: 'album.html', html: '<p>oi</p>', count: 1 };
    const moment = { id: 'm1', date: '2026-05-10', title: 'Serra', text: 'Pôr do sol' };
    const wrapper = await openRoom(
      { 'GET /relationships/moments': [moment], 'GET /relationships/moments/album': album },
      'Diário & Reflexões',
    );
    await wrapper.find('[data-action="export-album"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('.is-error').text()).toBe('Você não salvou o arquivo.');
    await wrapper.find('[data-action="export-album"]').trigger('click');
    await flushPromises();
    expect(save).toHaveBeenLastCalledWith({ name: 'album.html', text: '<p>oi</p>', type: 'text/html' });
    expect(wrapper.find('.is-notice').text()).toContain('salvo em HTML');
  });

  it('a reflexão guardada mostra todas as respostas, e a gratidão da semana só a da semana', async () => {
    const gratitude = (id: string, createdAt: string) => ({
      id,
      kind: 'gratitude',
      title: `Gratidão ${id}`,
      createdAt,
    });
    const wrapper = await openRoom(
      {
        'GET /relationships/reflections': [
          {
            id: 'r1',
            kind: 'after_fight',
            date: '2026-05-10',
            facts: 'Atrasei',
            whatToAskHer: 'Como foi?',
          },
        ],
        'GET /relationships/care': {
          items: [gratitude('nova', NOW), gratitude('velha', '2026-04-20T12:00:00.000Z')],
          pastHelpfulIdeas: [],
        },
      },
      'Diário & Reflexões',
    );
    const saved = wrapper.find('[data-reflections-list]').text();
    expect(saved).toContain('Os fatos: Atrasei');
    expect(saved).toContain('O que quero perguntar: Como foi?');
    const week = wrapper.find('[data-weekly-gratitude]').text();
    expect(week).toContain('Gratidão nova');
    expect(week).not.toContain('Gratidão velha');
  });

  it('rever um combinado permite marcar a próxima revisão', async () => {
    const agreement = { id: 'a1', status: 'active', title: 'Sem celular', reviewDate: '2026-05-11' };
    const wrapper = await openRoom(
      {
        'GET /relationships/agreements': [{ ...agreement, dueForReview: true }],
        'PATCH /relationships/agreements/a1/review': { agreement, safetyNotice: NO_ALERT },
      },
      'Diário & Reflexões',
    );
    await wrapper.find('[data-next-review="a1"]').setValue('2026-08-11');
    await wrapper.find('[data-review-works="a1"]').trigger('click');
    expect(bodyOf('PATCH /relationships/agreements/a1/review')).toEqual({
      outcome: 'works',
      nextReviewDate: '2026-08-11',
    });
  });

  it('a ajuda tem horário, pergunta se ajudou no dia e aceita "não ajudou"', async () => {
    const item = {
      id: 'c1',
      kind: 'discreet_help',
      title: 'Jantar pronto',
      scheduledDate: '2026-05-11',
      startMinute: 1080,
      helped: null,
      createdAt: NOW,
    };
    const later = { ...item, id: 'c2', scheduledDate: '2026-05-20' };
    const wrapper = await openRoom(
      {
        'GET /relationships/care': { items: [item, later], pastHelpfulIdeas: ['Jantar pronto'] },
        'PATCH /relationships/care/c1': { ...item, helped: 'no' },
        'POST /relationships/care': { item: { ...item, id: 'c3' }, safetyNotice: NO_ALERT },
      },
      'Cuidado',
    );
    expect(wrapper.find('[data-ask-helped="c1"]').exists()).toBe(true);
    expect(wrapper.find('[data-ask-helped="c2"]').exists()).toBe(false);
    expect(wrapper.find('.filter-pill').text()).toBe('Jantar pronto');
    await wrapper.find('[data-help-no="c1"]').trigger('click');
    await flushPromises();
    expect(bodyOf('PATCH /relationships/care/c1')).toMatchObject({ helped: 'no' });
    expect(wrapper.find('.filter-pill').exists()).toBe(false);
    await wrapper.find('[data-input="help-title"]').setValue('Mercado');
    await wrapper.find('[data-input="help-start"]').setValue('07:30');
    await wrapper.find('[data-input="help-title"]').trigger('submit');
    expect(bodyOf('POST /relationships/care')).toMatchObject({ startMinute: 450 });
  });

  it('a foto pequena segue como está; a grande é reduzida até caber', async () => {
    const small = await readPhoto(new File(['abc'], 'a.png', { type: 'image/png' }));
    expect(small).toBe('data:image/png;base64,YWJj');
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 4000, height: 3000, close }));
    const sizes: Array<[number, number]> = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      sizes.push([this.width, this.height]);
      return 'x'.repeat(this.width > 1200 ? 950_000 : 500_000);
    });
    const big = await readPhoto(new File([new Uint8Array(3_000_000)], 'b.jpg', { type: 'image/jpeg' }));
    expect(big).toHaveLength(500_000);
    expect(sizes).toEqual([
      [1600, 1200],
      [1600, 1200],
      [1200, 900],
    ]);
    expect(close).toHaveBeenCalledOnce();
  });
});
