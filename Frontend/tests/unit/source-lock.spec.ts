import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import SourceLockCard from '~/features/monitoring/components/SourceLockCard.vue';
import PassShelf from '~/features/shop/components/PassShelf.vue';
import RewardsManager from '~/features/shop/components/RewardsManager.vue';
import { purchaseBlocker, resetRewardsState, useRewards, type Reward } from '~/composables/useRewards';
import { resetSourceLockState, type RewardPass, type SourceLockView } from '~/composables/useSourceLock';
import { opensYouTube, parseSources, sourcesText, suggestedPrice } from '~/composables/utils/lockSources';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const notice = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('~/composables/ui/useNotice', () => notice);
vi.mock('~/composables/ui/useConfirm', () => ({ askConfirm: vi.fn().mockResolvedValue(true) }));

const NOW = new Date('2026-12-23T10:00:00-03:00').getTime();
const MIN = 60_000;
const manga: Reward = {
  id: 'r1',
  name: 'Mangá',
  description: '',
  price: 15,
  weeklyLimit: 0,
  active: true,
  boughtThisWeek: 0,
  sources: [{ matchType: 'domain', pattern: 'manga.com' }],
  minutes: 30,
};
const pass = (over: Partial<RewardPass> = {}): RewardPass => ({
  id: 'p1',
  kind: 'paid',
  rewardId: 'r1',
  name: 'Mangá',
  sources: manga.sources!,
  minutes: 30,
  remainingMs: 30 * MIN,
  runningUntil: null,
  started: false,
  ...over,
});
const view = (over: Partial<SourceLockView> = {}): SourceLockView => ({
  enabled: true,
  expired: false,
  expiresAt: '2027-01-22T13:00:00.000Z',
  includeOffDays: false,
  dailyLimitMinutes: 60,
  pending: null,
  current: { day: '2026-12-23', startsAt: NOW - 60 * MIN, endsAt: NOW + 600 * MIN },
  sources: [{ matchType: 'domain', pattern: 'manga.com', rewardId: 'r1' }],
  released: null,
  canRest: false,
  passes: [],
  usedMinutes: 0,
  freeAvailable: true,
  heldBy: null,
  guardian: { connected: true, extension: true, paused: false },
  ...over,
});

let mounted: VueWrapper | undefined;
let server: SourceLockView;
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] });
  resetRewardsState();
  resetSourceLockState();
  server = view();
  for (const fn of [http.get, http.post, http.patch, http.remove, notice.notify]) fn.mockReset();
  http.get.mockImplementation(async (url: string) => (url.startsWith('/rewards') ? [manga] : server));
});
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  vi.useRealTimers();
});

const open = async (component: Parameters<typeof mount>[0]) => {
  await useRewards().fetchRewards();
  mounted = mount(component);
  await flushPromises();
  return mounted;
};
const button = (wrapper: VueWrapper, text: string) =>
  wrapper.findAll('button').find((b) => b.text().includes(text))!;

describe('fontes escritas pela pessoa', () => {
  it('separa sites e programas, sugere o preço e reconhece o YouTube', () => {
    expect(parseSources('manga.com, Leitor.exe')).toEqual([
      { matchType: 'domain', pattern: 'manga.com' },
      { matchType: 'app', pattern: 'Leitor.exe' },
    ]);
    expect(suggestedPrice(30, 'keep')).toBe(30);
    expect(suggestedPrice(20, 'reduce')).toBe(25);
    expect(opensYouTube(parseSources('https://www.youtube.com/watch'))).toBe(true);
    expect(opensYouTube(parseSources('meuyoutube.com'))).toBe(false);
  });

  it('distingue o YouTube inteiro de um canal específico e preserva o cadastro ao editar', () => {
    const channel = parseSources('https://www.youtube.com/@Study.Canal/videos')[0];
    expect(channel).toEqual({ matchType: 'youtube-channel', pattern: '@study.canal' });
    expect(parseSources('youtube.com/@Study.Canal')).toEqual([channel]);
    expect(sourcesText([channel!])).toBe('youtube.com/@study.canal');
    expect(opensYouTube([channel!])).toBe(false);
  });

  it('a recompensa que espera o dia seguinte não pode ser resgatada', () => {
    expect(purchaseBlocker({ ...manga, availableFrom: '2026-12-24' }, 99)).toBe('Só a partir de 24/12');
  });
});

describe('passes na Taverna', () => {
  it('começa um passe guardado e conta o tempo', async () => {
    server = view({ passes: [pass()] });
    const shelf = await open(PassShelf);
    http.post.mockResolvedValue(
      view({ passes: [pass({ runningUntil: NOW + 30 * MIN, started: true })] }),
    );
    await button(shelf, 'Começar').trigger('click');
    await flushPromises();
    expect(http.post.mock.calls[0]![0]).toMatch(/\/guardian\/lock\/passes\/p1\/start$/);
    expect(shelf.get('[role="timer"]').text()).toContain('30:00');
    vi.advanceTimersByTime(5 * MIN);
    await flushPromises();
    expect(shelf.get('[role="timer"]').text()).toContain('25:00');
  });

  it('no foco o passe espera, com o motivo à vista', async () => {
    server = view({ heldBy: 'focus', passes: [pass({ remainingMs: 12 * MIN, started: true })] });
    const shelf = await open(PassShelf);
    expect(button(shelf, 'Continuar').attributes('disabled')).toBeDefined();
    expect(shelf.text()).toContain('Guardado até a sessão de foco acabar.');
    expect(shelf.text()).toContain('12 min');
  });

  it('usa o passe grátis e avisa quando o Guardião não está aberto', async () => {
    server = view({ guardian: { connected: false, extension: null, paused: false } });
    const shelf = await open(PassShelf);
    expect(shelf.text()).toContain('nada está sendo trancado');
    http.post.mockResolvedValue(view({ freeAvailable: false }));
    await shelf.get('form').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/free-pass$/), { rewardId: 'r1' });
    expect(shelf.find('form').exists()).toBe(false);
  });

  it('com mais de uma fonte, o passe grátis já vem com a primeira escolhida e aceita trocar', async () => {
    http.get.mockImplementation(async (url: string) =>
      url.startsWith('/rewards') ? [manga, { ...manga, id: 'r2', name: 'Vídeos' }] : server,
    );
    const shelf = await open(PassShelf);
    const select = shelf.get('select');
    expect((select.element as HTMLSelectElement).value).toBe('r1');
    http.post.mockResolvedValue(view());
    await select.setValue('r2');
    await shelf.get('form').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/free-pass$/), { rewardId: 'r2' });
  });

  it('com o Guardião pausado, não diz que está trancado', async () => {
    server = view({ guardian: { connected: true, extension: true, paused: true } });
    expect((await open(PassShelf)).text()).toContain('está pausado');
  });

  it('sem trava nem passe, não aparece', async () => {
    server = view({ enabled: false, current: null });
    expect((await open(PassShelf)).find('.passes').exists()).toBe(false);
  });
});

describe('trava na aba do Guardião', () => {
  it('só liga depois de mostrar o que muda', async () => {
    server = view({ enabled: false, current: null });
    const card = await open(SourceLockCard);
    await button(card, 'Ligar a trava').trigger('click');
    expect(http.patch).not.toHaveBeenCalled();
    expect(card.text()).toContain('Fecha manga.com');
    http.patch.mockResolvedValue(view());
    await button(card, 'Entendi, ligar').trigger('click');
    await flushPromises();
    expect(http.patch).toHaveBeenCalledWith(expect.stringMatching(/guardian\/lock$/), {
      enabled: true,
      confirmed: true,
    });
    expect(card.text()).toContain('Fontes fechadas até');
  });

  it('desligar espera amanhã, e dá para desistir', async () => {
    const card = await open(SourceLockCard);
    http.patch.mockResolvedValue(view({ pending: { fromDay: '2026-12-24', enabled: false } }));
    await button(card, 'Desligar a partir de amanhã').trigger('click');
    await flushPromises();
    expect(card.text()).toContain('Em 24/12: a trava desliga.');
    expect(button(card, 'Manter a trava ligada').exists()).toBe(true);
  });

  it('a emergência não exige motivo e mostra a recusa do servidor', async () => {
    const card = await open(SourceLockCard);
    http.post.mockRejectedValueOnce({ data: { message: 'Sem conexão com o banco.' } });
    await card.get('.emergency').trigger('submit');
    await flushPromises();
    expect(card.get('[role="alert"]').text()).toBeTruthy();
    http.post.mockResolvedValue(view({ current: null, released: 'emergency' }));
    await card.get('.emergency').trigger('submit');
    await flushPromises();
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/emergency$/), {});
    expect(card.text()).toContain('Fontes abertas pelo resto do dia.');
  });

  it('sem recompensa com fonte, explica por onde começar', async () => {
    server = view({ enabled: false, current: null, sources: [] });
    const card = await open(SourceLockCard);
    expect(card.text()).toContain('cadastre na Taverna');
    expect(button(card, 'Ligar a trava')).toBeUndefined();
  });
});

describe('cadastro da recompensa', () => {
  const manager = async () => {
    mounted = mount(RewardsManager, {
      props: { modelValue: true },
      global: {
        stubs: {
          'v-dialog': { template: '<div><slot /></div>' },
          ScrollPanel: { template: '<div><slot /><slot name="footer" /></div>' },
        },
      },
    });
    await flushPromises();
    return mounted;
  };

  it('cadastra com fontes e minutos, e avisa do YouTube inteiro', async () => {
    const wrapper = await manager();
    await wrapper.get('[data-reward="new"]').trigger('click');
    const form = wrapper.get('form');
    await form.get('[name="name"]').setValue('Vídeos');
    await form.get('input[value="screen"]').setValue();
    await form.get('[name="sources"]').setValue('youtube.com');
    expect(form.text()).toContain('youtube.com fecha o site inteiro');
    await form.get('input[value="keep"]').setValue();
    await form.get('.rm-link').trigger('click');
    http.post.mockResolvedValue({ ...manga, id: 'r2' });
    await form.trigger('submit');
    await flushPromises();
    expect(http.post.mock.calls[0]![1]).toEqual({
      name: 'Vídeos',
      price: 30,
      weeklyLimit: 0,
      sources: [{ matchType: 'domain', pattern: 'youtube.com' }],
      minutes: 30,
    });
  });

  it('mostra o que só muda amanhã e não some com a recompensa que tranca', async () => {
    const wrapper = await manager();
    http.remove.mockResolvedValue({ deleted: false, fromDay: '2026-12-24' });
    http.get.mockResolvedValue([{ ...manga, pending: { fromDay: '2026-12-24', remove: true } }]);
    await wrapper.get('[data-reward="r1"]').trigger('click');
    await wrapper.get('.rm-danger').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Sai da loja em 24/12');
  });

  it('a nova edição parte do que já está marcado para amanhã, para não o perder', async () => {
    const terms = { price: 10, weeklyLimit: 8, active: true, sources: manga.sources, minutes: 30 };
    http.get.mockResolvedValue([{ ...manga, pending: { fromDay: '2026-12-24', ...terms } }]);
    const wrapper = await manager();
    expect(wrapper.text()).toContain(
      'Muda em 24/12: 10 moedas, abre manga.com por 30 min, 8 por semana.',
    );
    await wrapper.get('[data-reward="r1"]').trigger('click');
    http.patch.mockResolvedValue(manga);
    await wrapper.get('[name="minutes"]').setValue(40);
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(http.patch.mock.calls[0]![1]).toEqual({ ...terms, minutes: 40 });
  });
});
