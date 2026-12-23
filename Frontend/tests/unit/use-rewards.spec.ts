import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { purchaseBlocker, resetRewardsState, useRewards, type Reward } from '~/composables/useRewards';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import RewardShop from '~/features/shop/components/RewardShop.vue';
import RewardsManager from '~/features/shop/components/RewardsManager.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const notice = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('~/composables/ui/useNotice', () => notice);
const confirm = vi.hoisted(() => ({ askConfirm: vi.fn() }));
vi.mock('~/composables/ui/useConfirm', () => confirm);

const reward = (over: Partial<Reward> = {}): Reward => ({
  id: 'r1',
  name: 'Série',
  description: '',
  price: 50,
  weeklyLimit: 0,
  active: true,
  boughtThisWeek: 0,
  ...over,
});

beforeEach(() => {
  resetRewardsState();
  resetCharacterState();
  window.localStorage.clear();
  for (const fn of [http.get, http.post, http.patch, http.remove, notice.notify, confirm.askConfirm]) {
    fn.mockReset();
  }
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('purchaseBlocker', () => {
  it('diz por que não dá para comprar, ou null', () => {
    expect(purchaseBlocker(reward(), 50)).toBeNull();
    expect(purchaseBlocker(reward(), 49)).toBe('Falta 1 moeda');
    expect(purchaseBlocker(reward(), 10)).toBe('Faltam 40 moedas');
    expect(purchaseBlocker(reward(), -5)).toBe('Faltam 50 moedas');
    expect(purchaseBlocker(reward({ active: false }), 999)).toBe('Desativada');
    expect(purchaseBlocker(reward({ weeklyLimit: 2, boughtThisWeek: 2 }), 999)).toBe(
      'Limite da semana atingido',
    );
    expect(purchaseBlocker(reward({ weeklyLimit: 2, boughtThisWeek: 1 }), 999)).toBeNull();
  });
});

describe('useRewards', () => {
  it('lista, cadastra, edita e apaga as recompensas do usuário', async () => {
    http.get.mockResolvedValue([reward()]);
    const api = useRewards();
    await api.fetchRewards('u');
    expect(http.get).toHaveBeenCalledWith('/rewards/u');
    expect(api.rewards.value).toHaveLength(1);

    http.post.mockResolvedValue(reward({ id: 'r2', name: 'Café', price: 10, active: false }));
    await api.createReward({ name: 'Café', price: 10 }, 'u');
    expect(http.post).toHaveBeenCalledWith('/rewards/u', { name: 'Café', price: 10 });
    expect(api.activeRewards.value.map((r) => r.id)).toEqual(['r1']);

    http.patch.mockResolvedValue(reward({ price: 40 }));
    await api.updateReward('r1', { price: 40 }, 'u');
    expect(http.patch).toHaveBeenCalledWith('/rewards/u/r1', { price: 40 });
    expect(api.rewards.value[0]!.price).toBe(40);

    http.remove.mockResolvedValue({ deleted: true });
    expect(await api.deleteReward('r1', 'u')).toBe(true);
    expect(api.rewards.value.map((r) => r.id)).toEqual(['r2']);
  });

  it('carrega uma vez só com ensure', async () => {
    http.get.mockResolvedValue([]);
    const api = useRewards();
    await api.ensureRewards('u');
    await api.ensureRewards('u');
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it('resgata: avisa, atualiza a recompensa e as moedas da ficha', async () => {
    useCharacter().snapshot.value = { status: 'active', coins: 80 } as any;
    http.get.mockResolvedValue({ status: 'active', coins: 30 });
    http.post.mockResolvedValue({ reward: reward({ boughtThisWeek: 1 }), coins: 30 });
    const api = useRewards();
    api.rewards.value = [reward()];
    expect(await api.redeemReward('r1', 'u')).toBe(true);
    expect(http.post).toHaveBeenCalledWith('/rewards/u/r1/redeem', {
      requestId: expect.any(String),
    });
    expect(api.rewards.value[0]!.boughtThisWeek).toBe(1);
    expect(useCharacter().snapshot.value!.coins).toBe(30);
    expect(notice.notify).toHaveBeenCalledWith('✦ Recompensa resgatada: Série. Aproveite! ✦', 'success');
  });

  it('mostra a mensagem do servidor quando a compra é recusada', async () => {
    http.post.mockRejectedValue({ data: { message: 'Faltam 5 moedas para esta recompensa.' } });
    expect(await useRewards().redeemReward('r1', 'u')).toBe(false);
    expect(notice.notify).toHaveBeenCalledWith('Faltam 5 moedas para esta recompensa.', 'info');
  });

  it('avisa quando cadastrar, salvar ou apagar falha', async () => {
    http.post.mockRejectedValue(new Error('x'));
    http.patch.mockRejectedValue(new Error('x'));
    http.remove.mockRejectedValue(new Error('x'));
    const api = useRewards();
    expect(await api.createReward({ name: 'A', price: 1 }, 'u')).toBeNull();
    expect(await api.updateReward('r1', { price: 2 }, 'u')).toBeNull();
    expect(await api.deleteReward('r1', 'u')).toBe(false);
    expect(notice.notify).toHaveBeenCalledTimes(3);
  });
});

describe('RewardShop (a loja do quadro da Taverna)', () => {
  it('mostra o saldo, as ativas e o motivo de não poder comprar', async () => {
    useCharacter().snapshot.value = { status: 'active', coins: 45 } as any;
    http.get.mockResolvedValue([
      reward({ id: 'a', name: 'Doce', price: 10 }),
      reward({ id: 'b', name: 'Série', price: 50 }),
      reward({ id: 'c', name: 'Desligada', active: false }),
      reward({ id: 'd', name: 'Café', price: 5, weeklyLimit: 1, boughtThisWeek: 1 }),
    ]);
    const w = mount(RewardShop);
    await flushPromises();
    expect(w.find('.shop-balance').text()).toBe('45 moedas');
    const items = w.findAll('.shop-item');
    expect(items.map((i) => i.find('strong').text())).toEqual(['Doce', 'Série', 'Café']);
    const buttons = w.findAll('.shop-buy');
    expect(buttons.map((b) => b.text())).toEqual([
      'Resgatar',
      'Faltam 5 moedas',
      'Limite da semana atingido',
    ]);
    expect(buttons[1]!.attributes('disabled')).toBeDefined();
    expect(items[2]!.text()).toContain('1/1 nesta semana');
    expect(items[1]!.find('.shop-work').text()).toBe('cerca de 3 tarefas médias e 9 focos');

    http.post.mockResolvedValue({ reward: reward({ id: 'a', name: 'Doce', price: 10 }), coins: 35 });
    await buttons[0]!.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/rewards\/.+\/a\/redeem$/), {
      requestId: expect.any(String),
    });
  });

  it('com a loja vazia, diz que o quadro está vazio e sugere o que cadastrar', async () => {
    http.get.mockResolvedValue([]);
    const w = mount(RewardShop);
    await flushPromises();
    expect(w.text()).toContain('Nenhuma recompensa no quadro ainda.');
    expect(w.text()).toContain('uma pausa longa, um doce, um episódio');
  });
});

describe('RewardsManager (cadastro)', () => {
  const stubs = {
    'v-dialog': { template: '<div><slot /></div>' },
    ScrollPanel: {
      template: '<section><slot /><slot name="footer" /></section>',
      props: ['title', 'subtitle'],
    },
  };

  it('só cadastra com nome, preço e limite válidos, e limpa o rascunho', async () => {
    http.get.mockResolvedValue([]);
    http.post.mockResolvedValue(reward({ id: 'n', name: 'Pausa longa', price: 30 }));
    const w = mount(RewardsManager, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    const vm = w.vm as any;
    expect(vm.canAdd).toBe(false);
    vm.draft.name = 'Pausa longa';
    vm.draft.price = 0;
    expect(vm.canAdd).toBe(false);
    vm.draft.price = 30;
    vm.draft.weeklyLimit = 51;
    expect(vm.canAdd).toBe(false);
    vm.draft.weeklyLimit = 2;
    expect(vm.canAdd).toBe(true);
    await vm.add();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/^\/rewards\//), {
      name: 'Pausa longa',
      price: 30,
      weeklyLimit: 2,
    });
    expect(vm.draft).toEqual({ name: '', price: 20, weeklyLimit: 0, sources: '', minutes: 30 });
    expect(w.text()).toContain('Na loja');
  });

  it('sugere o preço depois de perguntar se é para manter ou diminuir, e não salva a resposta', async () => {
    http.get.mockResolvedValue([]);
    http.post.mockResolvedValue(reward({ id: 'n', name: 'Mangá', price: 25 }));
    const w = mount(RewardsManager, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    const vm = w.vm as any;
    expect(w.find('.rm-goal').exists()).toBe(false);
    Object.assign(vm.draft, { name: 'Mangá', sources: 'manga.com', minutes: 20 });
    await flushPromises();
    expect(w.get('.rm-goal').text()).not.toContain('Preço sugerido');

    await w.get('input[value="keep"]').setValue();
    expect(w.get('.rm-goal').text()).toContain('Preço sugerido: 20 moedas');
    await w.get('input[value="reduce"]').setValue();
    expect(w.get('.rm-goal').text()).toContain('25 moedas, cerca de 2 tarefas médias e 3 focos');
    expect(vm.draft.price).toBe(20);
    await w.get('.rm-goal .rm-link').trigger('click');
    expect(vm.draft.price).toBe(25);

    vm.draft.minutes = '';
    await flushPromises();
    expect(w.get('.rm-goal').text()).not.toContain('Preço sugerido');
    vm.draft.minutes = 20;

    await vm.add();
    expect(http.post.mock.calls[0]![1]).toEqual({
      name: 'Mangá',
      price: 25,
      weeklyLimit: 0,
      sources: [{ matchType: 'domain', pattern: 'manga.com' }],
      minutes: 20,
    });
    expect(vm.goal).toBeNull();
  });

  it('ignora edições inválidas e só apaga depois de confirmar', async () => {
    http.get.mockResolvedValue([reward()]);
    const w = mount(RewardsManager, { props: { modelValue: true }, global: { stubs } });
    await flushPromises();
    const vm = w.vm as any;
    await vm.save(reward(), { price: 0 });
    await vm.save(reward(), { name: '  ' });
    await vm.save(reward(), { weeklyLimit: 1.5 });
    expect(http.patch).not.toHaveBeenCalled();

    confirm.askConfirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    http.remove.mockResolvedValue({ deleted: true });
    await vm.removeReward(reward());
    expect(http.remove).not.toHaveBeenCalled();
    await vm.removeReward(reward());
    expect(http.remove).toHaveBeenCalledTimes(1);
  });
});
