import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MarketView from '~/features/market/components/MarketView.vue';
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
  ],
  expiringCount: 1,
  lowCount: 0,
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
    apiFetch.patch.mockResolvedValue({
      ...sampleShopping,
      checkedItems: 1,
      items: [{ ...sampleShopping.items[0], checked: true, addedToPantry: true }],
    });
    apiFetch.post.mockImplementation((url: string) => {
      if (url.includes('reserve-routine')) return Promise.resolve(samplePrep(true));
      return Promise.resolve(sampleShopping);
    });
  });

  it('mostra lista por setor com desconto da despensa, receitas de vencimento e reserva na rotina', async () => {
    const wrapper = mount(MarketView, { global: { stubs } });
    await flushPromises();

    // Aba 1: Lista de compras
    expect(wrapper.text()).toContain('Açougue / Proteínas');
    expect(wrapper.text()).toContain('Peito de frango · 500 g');
    expect(wrapper.text()).toContain('já descontado 300 g da despensa');

    await wrapper.get('[data-shopping-check="auto_frango"]').setValue(true);
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith(
      '/nutrition/shopping-list/items/auto_frango',
      expect.objectContaining({ checked: true, sendToPantry: true }),
    );

    // Aba 2: Despensa com receitas que aproveitam item vencendo logo
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[1]?.trigger('click');
    expect(wrapper.text()).toContain('Receitas para aproveitar o que vence logo');
    expect(wrapper.text()).toContain('Frango com brócolis');

    // Aba 3: Dia de Cozinhar e Lembretes na véspera
    await tabs[2]?.trigger('click');
    expect(wrapper.text()).toContain('2 geladeira');
    expect(wrapper.text()).toContain('2 congelador');
    expect(wrapper.text()).toContain('Descongelar marmita para 31/12');

    await wrapper.get('[data-action="reserve-routine"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/prep-plan/reserve-routine',
      expect.objectContaining({ weekStart: '2026-12-28' }),
    );
    expect(wrapper.find('[data-routine-reserved="true"]').exists()).toBe(true);
    wrapper.unmount();
  });
});
