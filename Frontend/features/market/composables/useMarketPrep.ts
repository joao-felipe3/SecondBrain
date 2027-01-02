import { ref, type Ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { shiftDateKey, todayMondayKey } from '~/features/home/kitchen.types';
import type {
  BatchPrepPlan,
  KitchenReminderStatus,
  PantryOverview,
  ShoppingList,
} from '../market.types';

export function useMarketPrep() {
  const { get, post, patch, remove } = useApiFetch();

  const weekStart = ref<string>(todayMondayKey());
  const pantry = ref<PantryOverview | null>(null);
  const shopping = ref<ShoppingList | null>(null);
  const prepPlan = ref<BatchPrepPlan | null>(null);

  const loading = ref(false);
  const busy = ref(false);
  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  async function run<T>(flag: Ref<boolean>, fallback: string, fn: () => Promise<T>): Promise<T | null> {
    flag.value = true;
    error.value = null;
    try {
      return await fn();
    } catch (err) {
      error.value = err instanceof Error ? err.message : fallback;
      return null;
    } finally {
      flag.value = false;
    }
  }

  async function loadAll(targetWeek = weekStart.value) {
    weekStart.value = targetWeek;
    return run(loading, 'Não foi possível carregar o Mercado.', async () => {
      const q = encodeURIComponent(targetWeek);
      const [p, s, prep] = await Promise.all([
        get<PantryOverview>('/nutrition/pantry'),
        get<ShoppingList>(`/nutrition/shopping-list?weekStart=${q}`),
        get<BatchPrepPlan>(`/nutrition/prep-plan?weekStart=${q}`),
      ]);
      pantry.value = p;
      shopping.value = s;
      prepPlan.value = prep;
      weekStart.value = s.weekStart;
      return s;
    });
  }

  function stepWeek(deltaWeeks: number) {
    return loadAll(shiftDateKey(weekStart.value, deltaWeeks * 7));
  }

  async function regenerateShopping() {
    notice.value = null;
    const list = await run(busy, 'Não foi possível atualizar a lista de compras.', () =>
      post<ShoppingList>('/nutrition/shopping-list/generate', { weekStart: weekStart.value }),
    );
    if (list) {
      shopping.value = list;
      notice.value = 'Lista de compras recalculada do cardápio e da despensa.';
    }
    return list;
  }

  async function addShoppingItem(payload: Record<string, unknown>) {
    notice.value = null;
    const list = await run(busy, 'Não foi possível adicionar o item.', () =>
      post<ShoppingList>('/nutrition/shopping-list/items', {
        weekStart: weekStart.value,
        ...payload,
      }),
    );
    if (list) shopping.value = list;
    return list;
  }

  async function toggleShoppingItem(itemId: string, checked: boolean, sendToPantry = false) {
    notice.value = null;
    const list = await run(busy, 'Não foi possível atualizar o item.', () =>
      patch<ShoppingList>(`/nutrition/shopping-list/items/${encodeURIComponent(itemId)}`, {
        weekStart: weekStart.value,
        checked,
        sendToPantry,
      }),
    );
    if (list) {
      shopping.value = list;
      if (sendToPantry) {
        const fresh = await run(busy, 'Não foi possível atualizar a despensa.', () =>
          get<PantryOverview>('/nutrition/pantry'),
        );
        if (fresh) pantry.value = fresh;
        notice.value = 'Item marcado como comprado e adicionado à Despensa.';
      }
    }
    return list;
  }

  async function removeShoppingItem(itemId: string) {
    const list = await run(busy, 'Não foi possível remover o item.', () =>
      remove<ShoppingList>(
        `/nutrition/shopping-list/items/${encodeURIComponent(itemId)}?weekStart=${encodeURIComponent(weekStart.value)}`,
      ),
    );
    if (list) shopping.value = list;
    return list;
  }

  async function addPantryItem(payload: Record<string, unknown>) {
    notice.value = null;
    const ok = await run(busy, 'Não foi possível adicionar à despensa.', async () => {
      await post('/nutrition/pantry', payload);
      pantry.value = await get<PantryOverview>('/nutrition/pantry');
      return true;
    });
    if (ok) notice.value = 'Item salvo na Despensa.';
    return ok;
  }

  async function updatePantryItem(id: string, payload: Record<string, unknown>) {
    notice.value = null;
    return run(busy, 'Não foi possível atualizar o item.', async () => {
      await patch(`/nutrition/pantry/${encodeURIComponent(id)}`, payload);
      pantry.value = await get<PantryOverview>('/nutrition/pantry');
      return true;
    });
  }

  async function deletePantryItem(id: string) {
    return run(busy, 'Não foi possível remover da despensa.', async () => {
      await remove(`/nutrition/pantry/${encodeURIComponent(id)}`);
      pantry.value = await get<PantryOverview>('/nutrition/pantry');
      return true;
    });
  }

  async function generatePrepPlan(payload: Record<string, unknown> = {}) {
    notice.value = null;
    const plan = await run(busy, 'Não foi possível gerar o Dia de Cozinhar.', () =>
      post<BatchPrepPlan>('/nutrition/prep-plan/generate', {
        weekStart: weekStart.value,
        ...payload,
      }),
    );
    if (plan) {
      prepPlan.value = plan;
      notice.value = 'Sequência do lote e lembretes da véspera atualizados.';
    }
    return plan;
  }

  async function reservePrepBlock(payload: Record<string, unknown>) {
    notice.value = null;
    const plan = await run(busy, 'Não foi possível reservar o bloco na Rotina.', () =>
      post<BatchPrepPlan>('/nutrition/prep-plan/reserve-routine', {
        weekStart: weekStart.value,
        ...payload,
      }),
    );
    if (plan) {
      prepPlan.value = plan;
      notice.value = 'Bloco de Dia de Cozinhar reservado na sua Rotina Invisível.';
    }
    return plan;
  }

  async function togglePrepStep(stepId: string, done: boolean) {
    const plan = await run(busy, 'Não foi possível atualizar este passo.', () =>
      patch<BatchPrepPlan>(`/nutrition/prep-plan/steps/${encodeURIComponent(stepId)}`, {
        weekStart: weekStart.value,
        done,
      }),
    );
    if (plan) prepPlan.value = plan;
    return plan;
  }

  async function updateReminder(reminderId: string, status: KitchenReminderStatus) {
    const plan = await run(busy, 'Não foi possível atualizar o lembrete.', () =>
      patch<BatchPrepPlan>(`/nutrition/prep-plan/reminders/${encodeURIComponent(reminderId)}`, {
        weekStart: weekStart.value,
        status,
      }),
    );
    if (plan) prepPlan.value = plan;
    return plan;
  }

  async function addReminder(payload: Record<string, unknown>) {
    notice.value = null;
    const plan = await run(busy, 'Não foi possível criar o lembrete.', () =>
      post<BatchPrepPlan>('/nutrition/prep-plan/reminders', {
        weekStart: weekStart.value,
        ...payload,
      }),
    );
    if (plan) {
      prepPlan.value = plan;
      notice.value = 'Lembrete de logística adicionado.';
    }
    return plan;
  }

  return {
    weekStart,
    pantry,
    shopping,
    prepPlan,
    loading,
    busy,
    notice,
    error,
    loadAll,
    stepWeek,
    regenerateShopping,
    addShoppingItem,
    toggleShoppingItem,
    removeShoppingItem,
    addPantryItem,
    updatePantryItem,
    deletePantryItem,
    generatePrepPlan,
    reservePrepBlock,
    togglePrepStep,
    updateReminder,
    addReminder,
  };
}
