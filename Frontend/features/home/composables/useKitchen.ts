import { ref, type Ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import {
  shiftDateKey,
  todayMondayKey,
  type HealthProfile,
  type MealPlanTemplateSummary,
  type NutritionRecipe,
  type WeeklyMealPlan,
} from '../kitchen.types';

function triggerJsonDownload(filename: string, data: unknown) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(href);
}

export function useKitchen() {
  const { fetch, get, post, patch, remove } = useApiFetch();

  const profile = ref<HealthProfile | null>(null);
  const recipes = ref<NutritionRecipe[]>([]);
  const weekStart = ref<string>(todayMondayKey());
  const weekPlan = ref<WeeklyMealPlan | null>(null);
  const templates = ref<MealPlanTemplateSummary[]>([]);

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
    return run(loading, 'Não foi possível carregar a Cozinha.', async () => {
      const [p, r, plan, tpl] = await Promise.all([
        get<HealthProfile>('/nutrition/profile'),
        get<NutritionRecipe[]>('/nutrition/recipes'),
        get<WeeklyMealPlan>(`/nutrition/meal-plans/week?weekStart=${encodeURIComponent(targetWeek)}`),
        get<MealPlanTemplateSummary[]>('/nutrition/meal-plans/templates'),
      ]);
      profile.value = p;
      recipes.value = r;
      weekPlan.value = plan;
      weekStart.value = plan.weekStart;
      templates.value = tpl;
      return plan;
    });
  }

  async function loadWeek(targetWeek: string) {
    weekStart.value = targetWeek;
    return run(busy, 'Não foi possível carregar esta semana.', async () => {
      const plan = await get<WeeklyMealPlan>(
        `/nutrition/meal-plans/week?weekStart=${encodeURIComponent(targetWeek)}`,
      );
      weekPlan.value = plan;
      weekStart.value = plan.weekStart;
      return plan;
    });
  }

  function stepWeek(deltaWeeks: number) {
    return loadWeek(shiftDateKey(weekStart.value, deltaWeeks * 7));
  }

  async function syncWithRoutine() {
    notice.value = null;
    const plan = await run(busy, 'Não foi possível sincronizar com a Rotina Invisível.', () =>
      post<WeeklyMealPlan>('/nutrition/meal-plans/week/sync-routine', {
        weekStart: weekStart.value,
      }),
    );
    if (plan) {
      weekPlan.value = plan;
      notice.value = 'Cardápio atualizado com seus horários da Rotina Invisível.';
    }
    return plan;
  }

  async function updateSlot(slotId: string, body: Record<string, unknown>) {
    notice.value = null;
    const plan = await run(busy, 'Não foi possível salvar esta refeição.', () =>
      patch<WeeklyMealPlan>(`/nutrition/meal-plans/week/slots/${encodeURIComponent(slotId)}`, {
        weekStart: weekStart.value,
        ...body,
      }),
    );
    if (plan) weekPlan.value = plan;
    return plan;
  }

  async function togglePlanB(slotId: string) {
    notice.value = null;
    const plan = await run(busy, 'Não foi possível alternar o Plano B.', () =>
      post<WeeklyMealPlan>(
        `/nutrition/meal-plans/week/slots/${encodeURIComponent(slotId)}/toggle-plan-b`,
        { weekStart: weekStart.value },
      ),
    );
    if (plan) {
      weekPlan.value = plan;
      notice.value = 'Troca aplicada — sem culpa e sem perda de progresso.';
    }
    return plan;
  }

  async function repeatPreviousWeek() {
    notice.value = null;
    const plan = await run(busy, 'Não há cardápio na semana anterior para repetir.', () =>
      post<WeeklyMealPlan>('/nutrition/meal-plans/week/repeat', {
        targetWeekStart: weekStart.value,
      }),
    );
    if (plan) {
      weekPlan.value = plan;
      notice.value = 'Semana anterior repetida e ajustada para a rotina desta semana.';
    }
    return plan;
  }

  async function applyTemplate(templateId: string) {
    notice.value = null;
    const plan = await run(busy, 'Não foi possível aplicar o cardápio salvo.', () =>
      post<WeeklyMealPlan>('/nutrition/meal-plans/week/repeat', {
        targetWeekStart: weekStart.value,
        templateId,
      }),
    );
    if (plan) {
      weekPlan.value = plan;
      notice.value = 'Cardápio salvo aplicado nesta semana.';
    }
    return plan;
  }

  async function saveCurrentAsTemplate(templateName: string) {
    notice.value = null;
    const created = await run(busy, 'Não foi possível salvar o cardápio.', () =>
      post<MealPlanTemplateSummary>('/nutrition/meal-plans/templates', {
        templateName,
        weekStart: weekStart.value,
      }),
    );
    if (created) {
      templates.value = [created, ...templates.value];
      notice.value = `Cardápio "${created.templateName}" salvo para repetir quando quiser.`;
    }
    return created;
  }

  async function deleteTemplate(templateId: string) {
    const res = await run(busy, 'Não foi possível remover o cardápio salvo.', () =>
      remove<{ deleted: true }>(`/nutrition/meal-plans/templates/${encodeURIComponent(templateId)}`),
    );
    if (res) {
      templates.value = templates.value.filter((t) => t.id !== templateId);
    }
    return res;
  }

  async function saveProfile(payload: Partial<HealthProfile>) {
    notice.value = null;
    const saved = await run(busy, 'Não foi possível salvar seu perfil.', () =>
      fetch<HealthProfile>('/nutrition/profile', { method: 'PUT', body: payload }),
    );
    if (saved) {
      profile.value = saved;
      notice.value = 'Perfil e preferências de privacidade salvos.';
    }
    return saved;
  }

  async function createRecipe(payload: Partial<NutritionRecipe>) {
    notice.value = null;
    const created = await run(busy, 'Não foi possível criar a receita.', () =>
      post<NutritionRecipe>('/nutrition/recipes', payload),
    );
    if (created) {
      recipes.value = [created, ...recipes.value];
      notice.value = `Receita "${created.title}" adicionada à Cozinha.`;
    }
    return created;
  }

  async function updateRecipe(id: string, payload: Partial<NutritionRecipe>) {
    notice.value = null;
    const updated = await run(busy, 'Não foi possível atualizar a receita.', () =>
      patch<NutritionRecipe>(`/nutrition/recipes/${encodeURIComponent(id)}`, payload),
    );
    if (updated) {
      recipes.value = recipes.value.map((r) => (r.id === updated.id ? updated : r));
      notice.value = `Receita "${updated.title}" atualizada.`;
    }
    return updated;
  }

  async function deleteRecipe(id: string) {
    notice.value = null;
    const res = await run(busy, 'Não foi possível excluir a receita.', () =>
      remove<{ deleted: true }>(`/nutrition/recipes/${encodeURIComponent(id)}`),
    );
    if (res) {
      recipes.value = recipes.value.filter((r) => r.id !== id);
      notice.value = 'Receita removida.';
    }
    return res;
  }

  async function exportHealthData() {
    notice.value = null;
    const payload = await run(busy, 'Não foi possível exportar os dados.', () =>
      get<Record<string, unknown>>('/nutrition/export'),
    );
    if (payload) {
      triggerJsonDownload(`cozinha-dados-${weekStart.value}.json`, payload);
      notice.value = 'Exportação JSON concluída.';
    }
    return payload;
  }

  async function deleteAllHealthData() {
    notice.value = null;
    const res = await run(busy, 'Não foi possível apagar os dados.', () =>
      remove<{ deleted: true }>('/nutrition/data'),
    );
    if (res) {
      await loadAll(todayMondayKey());
      notice.value = 'Todos os dados de alimentação e perfil foram apagados.';
    }
    return res;
  }

  return {
    profile,
    recipes,
    weekStart,
    weekPlan,
    templates,
    loading,
    busy,
    notice,
    error,
    loadAll,
    loadWeek,
    stepWeek,
    syncWithRoutine,
    updateSlot,
    togglePlanB,
    repeatPreviousWeek,
    applyTemplate,
    saveCurrentAsTemplate,
    deleteTemplate,
    saveProfile,
    createRecipe,
    updateRecipe,
    deleteRecipe,
    exportHealthData,
    deleteAllHealthData,
  };
}
