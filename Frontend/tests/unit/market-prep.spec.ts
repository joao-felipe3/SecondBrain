import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MarketView from '~/features/market/components/MarketView.vue';
import { useMarketPrep } from '~/features/market/composables/useMarketPrep';
import type { BatchPrepPlan, PantryOverview, ShoppingList } from '~/features/market/market.types';

const apiFetch = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => apiFetch,
}));

const stubs = {
  NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
};

const samplePantry: PantryOverview = {
  items: [
    {
      id: 'p1',
      name: 'Brócolis',
      quantity: 200,
      unit: 'g',
      aisle: 'produce',
      status: 'in_stock',
      storageLocation: 'fridge',
      expiresOn: '2026-12-31',
      expiryState: 'expiring_soon',
      daysLeft: 1,
      notes: '',
    },
    {
      id: 'p2',
      name: 'Arroz',
      quantity: 100,
      unit: 'g',
      aisle: 'pantry',
      status: 'low',
      storageLocation: 'pantry',
      expiresOn: null,
      expiryState: 'none',
      daysLeft: null,
      notes: '',
    },
  ],
  expiringCount: 1,
  lowCount: 1,
  suggestedRecipes: [
    {
      recipeId: 'r1',
      recipeTitle: 'Frango com brócolis',
      matchedIngredients: ['Brócolis'],
      prepMinutes: 25,
    },
  ],
};

const sampleShopping: ShoppingList = {
  id: 's1',
  weekStart: '2026-12-28',
  generatedAt: '2026-12-30T10:00:00.000Z',
  totalItems: 1,
  checkedItems: 0,
  items: [
    {
      id: 'auto_frango',
      name: 'Peito de frango',
      quantity: 500,
      unit: 'g',
      aisle: 'meat',
      neededQuantity: 800,
      pantryDeducted: 300,
      checked: false,
      manual: false,
      recipeTitles: ['Frango com brócolis'],
      addedToPantry: false,
    },
  ],
};

const samplePrep = (reserved = false): BatchPrepPlan => ({
  id: 'prep-1',
  weekStart: '2026-12-28',
  prepDate: '2026-12-27',
  startMinute: 900,
  durationMinutes: 90,
  routineCommitmentId: reserved ? 'comm-1' : null,
  steps: [
    {
      id: 'step_portion_r1',
      order: 1,
      recipeId: 'r1',
      recipeTitle: 'Frango com brócolis',
      phase: 'portion',
      instruction: 'Porcionar: 2 para geladeira e 2 para congelador.',
      estimatedMinutes: 10,
      fridgePortions: 2,
      freezerPortions: 2,
      done: false,
    },
  ],
  reminders: [
    {
      id: 'rem_thaw_2026-12-31',
      kind: 'thaw',
      title: 'Descongelar marmita para 31/12',
      detail: 'Passar para a geladeira na véspera: Frango com brócolis.',
      remindDate: '2026-12-30',
      remindMinute: 1200,
      targetDate: '2026-12-31',
      status: 'pending',
    },
  ],
});

describe('Mercado & Dia de Cozinhar (Fase 19 Fatia 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiFetch.get.mockImplementation((url: string) => {
      if (url === '/nutrition/pantry') return Promise.resolve(samplePantry);
      if (url.startsWith('/nutrition/shopping-list')) return Promise.resolve(sampleShopping);
      if (url.startsWith('/nutrition/prep-plan')) return Promise.resolve(samplePrep(false));
      return Promise.resolve(null);
    });
    apiFetch.patch.mockImplementation((url: string) => {
      if (url.includes('/prep-plan/')) return Promise.resolve(samplePrep(true));
      if (url.includes('/pantry/')) return Promise.resolve({ id: 'p1' });
      return Promise.resolve({
        ...sampleShopping,
        checkedItems: 1,
        items: [{ ...sampleShopping.items[0], checked: true, addedToPantry: true }],
      });
    });
    apiFetch.post.mockImplementation((url: string) => {
      if (url.includes('reserve-routine')) return Promise.resolve(samplePrep(true));
      if (url.includes('/prep-plan/')) return Promise.resolve(samplePrep(false));
      if (url === '/nutrition/pantry') return Promise.resolve({ id: 'p3' });
      return Promise.resolve(sampleShopping);
    });
    apiFetch.remove.mockImplementation((url: string) => {
      if (url.includes('/shopping-list/'))
        return Promise.resolve({ ...sampleShopping, items: [], totalItems: 0 });
      return Promise.resolve({ deleted: true });
    });
  });

  it('mostra lista por setor com desconto da despensa, adiciona/remove item e regenera', async () => {
    const wrapper = mount(MarketView, { global: { stubs } });
    await flushPromises();

    expect(wrapper.text()).toContain('Açougue / Proteínas');
    expect(wrapper.text()).toContain('Peito de frango · 500 g');
    expect(wrapper.text()).toContain('já descontado 300 g da despensa');

    await wrapper.get('[data-shopping-check="auto_frango"]').setValue(true);
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith(
      '/nutrition/shopping-list/items/auto_frango',
      expect.objectContaining({ checked: true, sendToPantry: true }),
    );

    await wrapper.get('[data-action="regenerate-shopping"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith('/nutrition/shopping-list/generate', {
      weekStart: '2026-12-28',
    });

    const input = wrapper.get('input[aria-label="Nome do item manual"]');
    await input.setValue('Azeite');
    await wrapper.get('form.market-quick-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/shopping-list/items',
      expect.objectContaining({ name: 'Azeite' }),
    );

    await wrapper.get('button[aria-label="Remover item"]').trigger('click');
    await flushPromises();
    expect(apiFetch.remove).toHaveBeenCalled();

    wrapper.unmount();
  });

  it('filtra despensa, cria/atualiza/remove item e gerencia Dia de Cozinhar + lembretes', async () => {
    const wrapper = mount(MarketView, { global: { stubs } });
    await flushPromises();

    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[1]?.trigger('click');
    expect(wrapper.text()).toContain('Receitas para aproveitar o que vence logo');
    expect(wrapper.text()).toContain('Frango com brócolis');

    // Filtra vencendo e acabando
    const filterButtons = wrapper.findAll('.filter-pill');
    await filterButtons[1]?.trigger('click');
    await filterButtons[2]?.trigger('click');
    await filterButtons[0]?.trigger('click');

    // Abre formulário e adiciona item na despensa
    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('+ Item na despensa'))
      ?.trigger('click');
    await wrapper.get('form.recipe-form input[required]').setValue('Tomate');
    await wrapper.get('form.recipe-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/pantry',
      expect.objectContaining({ name: 'Tomate' }),
    );

    // Altera status e remove item da despensa
    await wrapper.get('select[aria-label="Status de Brócolis"]').setValue('low');
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith('/nutrition/pantry/p1', { status: 'low' });

    await wrapper.get('button[aria-label="Remover da despensa"]').trigger('click');
    await flushPromises();
    expect(apiFetch.remove).toHaveBeenCalledWith('/nutrition/pantry/p1');

    // Aba 3: Dia de Cozinhar e Lembretes na véspera
    await tabs[2]?.trigger('click');
    expect(wrapper.text()).toContain('2 geladeira');
    expect(wrapper.text()).toContain('2 congelador');
    expect(wrapper.text()).toContain('Descongelar marmita para 31/12');

    await wrapper.get('[data-action="generate-prep"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/prep-plan/generate',
      expect.objectContaining({ weekStart: '2026-12-28' }),
    );

    await wrapper.get('[data-action="reserve-routine"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/prep-plan/reserve-routine',
      expect.objectContaining({ weekStart: '2026-12-28' }),
    );
    expect(wrapper.find('[data-routine-reserved="true"]').exists()).toBe(true);

    await wrapper.get('[data-prep-step="step_portion_r1"]').setValue(true);
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith(
      '/nutrition/prep-plan/steps/step_portion_r1',
      expect.objectContaining({ done: true }),
    );

    await wrapper.get('[data-reminder-done="rem_thaw_2026-12-31"]').trigger('click');
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith(
      '/nutrition/prep-plan/reminders/rem_thaw_2026-12-31',
      expect.objectContaining({ status: 'done' }),
    );

    await wrapper
      .findAll('button')
      .find((b) => b.text().includes('+ Lembrete extra'))
      ?.trigger('click');
    await wrapper.get('form.market-quick-form input[type="text"]').setValue('Descongelar peixe');
    await wrapper.get('form.market-quick-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/prep-plan/reminders',
      expect.objectContaining({ title: 'Descongelar peixe' }),
    );

    wrapper.unmount();
  });

  it('cobre navegação de semana e tratamento de erro no composable useMarketPrep', async () => {
    const market = useMarketPrep();
    await market.loadAll('2026-12-28');
    await market.stepWeek(1);
    expect(apiFetch.get).toHaveBeenCalledWith('/nutrition/shopping-list?weekStart=2027-01-04');

    apiFetch.post.mockRejectedValueOnce(new Error('Falha de rede'));
    const res = await market.regenerateShopping();
    expect(res).toBeNull();
    expect(market.error.value).toBe('Falha de rede');
  });
});
