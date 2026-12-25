import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PhoneRest from '~/features/shop/components/PhoneRest.vue';
import RestEasel from '~/features/shop/components/RestEasel.vue';
import RewardShop from '~/features/shop/components/RewardShop.vue';
import RecoveryDialog from '~/features/recovery/components/RecoveryDialog.vue';
import { resetCharacterState } from '~/composables/useCharacter';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetRecoveryState, useRecovery } from '~/composables/useRecovery';
import { resetRewardsState, type Reward } from '~/composables/useRewards';
import { resetSourceLockState, type RewardPass, type SourceLockView } from '~/composables/useSourceLock';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
enableAutoUnmount(afterEach);

const NOW = new Date('2026-12-24T10:00:00-03:00').getTime();
const MIN = 60_000;
const button = (w: VueWrapper, label: string) => w.findAll('button').find((b) => b.text() === label)!;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  window.localStorage.clear();
  setActivePinia(createPinia());
  resetCharacterState();
  resetPomodoroState();
  resetRecoveryState();
  resetRewardsState();
  resetSourceLockState();
  Object.values(http).forEach((f) => f.mockReset());
  http.get.mockResolvedValue(null);
  http.post.mockResolvedValue({});
});
afterEach(() => void vi.useRealTimers());

describe.each([
  ['cavalete', RestEasel],
  ['cartão do celular', PhoneRest],
])('descansar na Taverna: %s', (_, Rest) => {
  const dialog = () =>
    mount(RecoveryDialog, {
      global: { stubs: { 'v-dialog': { props: ['modelValue'], template: '<div><slot /></div>' } } },
    });

  it('um clique começa o suspiro; parar volta à sala, sem passar pela lista', async () => {
    usePomodoro().startFocus('t1');
    const w = mount(Rest, { attachTo: document.body });
    const d = dialog();
    expect(w.text()).not.toMatch(/prêmio|Sanidade|XP/);
    await w.get('[data-rest=sigh]').trigger('click');
    await flushPromises();
    expect(d.text()).toContain('Inspire pelo nariz');
    expect(usePomodoro().isPaused.value).toBe(true);
    await button(d, 'Parar').trigger('click');
    await flushPromises();
    expect(useRecovery().isOpen.value).toBe(false);
    expect(d.find('.quest').exists()).toBe(false);
    expect(document.activeElement).toBe(w.get('[data-rest=sigh]').element);
  });

  it('a caminhada conta ali mesmo, sem janela, até acabar', async () => {
    const w = mount(Rest, { attachTo: document.body });
    await w.get('[data-rest=walk]').trigger('click');
    await flushPromises();
    expect(useRecovery().isOpen.value).toBe(false);
    expect(document.activeElement).toBe(w.get('h2').element);
    await vi.advanceTimersByTimeAsync(3 * MIN);
    expect(w.get('[role=timer]').text()).toMatch(/^0?7:00$/);
    await vi.advanceTimersByTimeAsync(7 * MIN);
    expect(w.get('h2').text()).toBe('Você caminhou');
    await button(w, 'Terminar').trigger('click');
    expect(useRecovery().isOpen.value).toBe(true);
  });

  it('desistir da caminhada devolve as duas opções', async () => {
    const w = mount(Rest);
    await w.get('[data-rest=walk]').trigger('click');
    await button(w, 'Desistir').trigger('click');
    expect(useRecovery().quest.value).toBeNull();
    expect(w.findAll('[data-rest]')).toHaveLength(2);
  });
});

describe('quadro da loja', () => {
  const manga = {
    id: 'r1',
    name: 'Mangá',
    description: '',
    price: 15,
    weeklyLimit: 3,
    active: true,
    boughtThisWeek: 1,
    sources: [{ matchType: 'domain', pattern: 'manga.com' }],
    minutes: 30,
  } as Reward;
  const pass = (over: Partial<RewardPass> = {}) =>
    ({
      id: 'p1',
      kind: 'paid',
      rewardId: 'r1',
      name: 'Mangá',
      sources: [],
      minutes: 30,
      remainingMs: 30 * MIN,
      runningUntil: null,
      started: false,
      ...over,
    }) as RewardPass;
  const view = (over: Partial<SourceLockView> = {}) =>
    ({
      enabled: true,
      expired: false,
      dailyLimitMinutes: 60,
      usedMinutes: 10,
      current: { day: '2026-12-24', startsAt: NOW - MIN, endsAt: NOW + 600 * MIN },
      passes: [],
      freeAvailable: false,
      heldBy: null,
      guardian: { connected: true, extension: true, paused: false },
      ...over,
    }) as SourceLockView;
  const open = async (lock: SourceLockView) => {
    http.get.mockImplementation(async (url: string) => {
      if (url.startsWith('/rewards')) return [manga];
      return url.includes('/lock') ? lock : { coins: 40 };
    });
    const w = mount(RewardShop);
    await flushPromises();
    return w;
  };

  it('a recompensa cabe em duas linhas, com tudo o que a pessoa precisa saber', async () => {
    const w = await open(view({ enabled: false, current: null }));
    expect(w.get('.shop-item small').text()).toBe(
      'Cerca de 1 tarefa média e 2 focos · abre por 30 min · 1 de 3 nesta semana',
    );
    expect(w.find('.pass-line').exists()).toBe(false);
  });

  it('o passe guardado é uma linha e começa dali', async () => {
    const w = await open(view({ passes: [pass()] }));
    expect(w.get('.pass-now').text()).toBe('Mangá, 30 min');
    expect(w.find('.shop-item').exists()).toBe(true);
    http.post.mockResolvedValue(view({ passes: [pass({ runningUntil: NOW + 30 * MIN })] }));
    await button(w, 'Começar').trigger('click');
    await flushPromises();
    expect(http.post.mock.calls[0]![0]).toMatch(/\/passes\/p1\/start$/);
    expect(w.get('.pass-now').text()).toBe('Mangá: 30:00');
  });

  it('o motivo e o resto dos passes abrem no lugar da loja', async () => {
    const w = await open(view({ heldBy: 'focus', passes: [pass()] }));
    expect(w.get('.pass-now').text()).toBe('Mangá, 30 min, guardado');
    await button(w, 'Passes').trigger('click');
    expect(w.text()).toContain('Guardado até a sessão de foco acabar.');
    expect(w.find('.shop-item').exists()).toBe(false);
    await button(w, 'Voltar à loja').trigger('click');
    expect(w.find('.shop-item').exists()).toBe(true);
  });

  it('com o Guardião fechado, a linha avisa e o motivo está na lista', async () => {
    const guardian = { connected: false, extension: null, paused: false };
    const w = await open(view({ guardian, passes: [pass()] }));
    expect(w.get('.pass-now').text()).toBe('A trava está com um problema');
    await button(w, 'Passes').trigger('click');
    expect(w.text()).toContain('nada está sendo trancado');
  });

  it('cadastrar recompensas fica no pé do quadro', async () => {
    const w = await open(view());
    await w.get('.board-manage').trigger('click');
    expect(w.emitted('manage')).toHaveLength(1);
  });
});
