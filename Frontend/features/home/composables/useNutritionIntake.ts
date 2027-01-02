import { ref, type Ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import {
  shiftDateKey,
  todayDateKeyLocal,
  type BarcodeLookupResult,
  type DailyNutritionSummary,
  type FoodReferenceItem,
  type LoggedFoodItem,
  type MealLogItem,
  type ParsedMealDraftResult,
  type WeeklyMicronutrientsSummary,
} from '../kitchen.types';

export function mondayOf(dateKey: string): string {
  const dow = new Date(`${dateKey}T12:00:00.000Z`).getUTCDay();
  return shiftDateKey(dateKey, dow === 0 ? -6 : 1 - dow);
}

export function scaleFoodToLoggedItem(
  food: FoodReferenceItem,
  grams: number,
  unitLabel: string,
): LoggedFoodItem {
  const safeGrams = Math.max(1, Math.round(grams));
  const f = safeGrams / 100;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    foodId: food.id,
    name: food.name,
    quantity: 1,
    unitLabel,
    grams: safeGrams,
    source: food.source,
    sourceAttribution: food.sourceAttribution,
    reliableMicronutrients: food.reliableMicronutrients,
    macros: {
      kcal: Math.round(food.per100g.kcal * f),
      proteinG: r1(food.per100g.proteinG * f),
      carbsG: r1(food.per100g.carbsG * f),
      fatG: r1(food.per100g.fatG * f),
      fiberG: r1(food.per100g.fiberG * f),
    },
    micros: {
      ironMg: r1(food.microsPer100g.ironMg * f),
      calciumMg: r1(food.microsPer100g.calciumMg * f),
      potassiumMg: Math.round(food.microsPer100g.potassiumMg * f),
      vitaminCMg: r1(food.microsPer100g.vitaminCMg * f),
      vitaminDMcg: r1(food.microsPer100g.vitaminDMcg * f),
      vitaminB12Mcg: r1(food.microsPer100g.vitaminB12Mcg * f),
      magnesiumMg: r1(food.microsPer100g.magnesiumMg * f),
      sodiumMg: Math.round(food.microsPer100g.sodiumMg * f),
    },
  };
}

export function useNutritionIntake(onPlanChanged?: () => Promise<unknown> | void) {
  const { get, post, patch, remove } = useApiFetch();

  const selectedDate = ref(todayDateKeyLocal());
  const dayLogs = ref<MealLogItem[]>([]);
  const dailySummary = ref<DailyNutritionSummary | null>(null);
  const weeklyMicros = ref<WeeklyMicronutrientsSummary | null>(null);
  const foodResults = ref<FoodReferenceItem[]>([]);
  const foodAttribution = ref('Tabela TACO (4ª ed., NEPA/UNICAMP)');
  const barcodeResult = ref<BarcodeLookupResult | null>(null);
  const parsedDraft = ref<ParsedMealDraftResult | null>(null);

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

  async function loadDayData(date = selectedDate.value) {
    selectedDate.value = date;
    const weekStart = mondayOf(date);
    return run(busy, 'Não foi possível carregar o registro alimentar.', async () => {
      const [logs, summary, micros] = await Promise.all([
        get<MealLogItem[]>(`/nutrition/logs?date=${encodeURIComponent(date)}`),
        get<DailyNutritionSummary>(`/nutrition/summary/day?date=${encodeURIComponent(date)}`),
        get<WeeklyMicronutrientsSummary>(
          `/nutrition/summary/week-micros?weekStart=${encodeURIComponent(weekStart)}`,
        ),
      ]);
      dayLogs.value = logs;
      dailySummary.value = summary;
      weeklyMicros.value = micros;
      return summary;
    });
  }

  function stepDate(deltaDays: number) {
    return loadDayData(shiftDateKey(selectedDate.value, deltaDays));
  }

  async function searchFoods(q = '') {
    const res = await run(busy, 'Não foi possível buscar na base de alimentos.', () =>
      get<{ attribution: string; foods: FoodReferenceItem[] }>(
        `/nutrition/foods?q=${encodeURIComponent(q)}`,
      ),
    );
    if (res) {
      foodResults.value = res.foods;
      foodAttribution.value = res.attribution;
    }
    return res;
  }

  async function lookupBarcode(barcode: string) {
    barcodeResult.value = null;
    const res = await run(busy, 'Não foi possível consultar o código de barras.', () =>
      get<BarcodeLookupResult>(`/nutrition/foods/barcode/${encodeURIComponent(barcode.trim())}`),
    );
    if (res) barcodeResult.value = res;
    return res;
  }

  async function saveCustomFood(payload: Record<string, unknown>) {
    notice.value = null;
    const saved = await run(busy, 'Não foi possível salvar o alimento.', () =>
      post<FoodReferenceItem>('/nutrition/foods', payload),
    );
    if (saved) {
      foodResults.value = [saved, ...foodResults.value.filter((f) => f.id !== saved.id)];
      notice.value = `Alimento "${saved.name}" salvo com correção manual.`;
    }
    return saved;
  }

  async function parseFreeText(text: string) {
    parsedDraft.value = null;
    const res = await run(busy, 'Não foi possível interpretar o texto da refeição.', () =>
      post<ParsedMealDraftResult>('/nutrition/logs/parse-text', { text }),
    );
    if (res) parsedDraft.value = res;
    return res;
  }

  async function confirmMealLog(title: string, items: LoggedFoodItem[]) {
    notice.value = null;
    const created = await run(busy, 'Não foi possível salvar o registro alimentar.', () =>
      post<MealLogItem>('/nutrition/logs', {
        date: selectedDate.value,
        title: title.trim() || 'Refeição registrada',
        items,
      }),
    );
    if (created) {
      parsedDraft.value = null;
      notice.value = `"${created.title}" registrada com sucesso.`;
      await loadDayData(selectedDate.value);
    }
    return created;
  }

  /** Com `overrideTitle`, registra outra coisa no lugar do prato planejado. */
  async function logFromPlannedSlot(
    slotId: string,
    weekStart: string,
    portionMultiplier = 1,
    overrideTitle?: string,
  ) {
    notice.value = null;
    const created = await run(busy, 'Não foi possível registrar a refeição planejada.', () =>
      post<MealLogItem>('/nutrition/logs/from-slot', {
        slotId,
        weekStart,
        portionMultiplier,
        ...(overrideTitle ? { overrideTitle } : {}),
      }),
    );
    if (created) {
      notice.value = `"${created.title}" registrada em 1 toque!`;
      await Promise.all([loadDayData(created.date), onPlanChanged?.()]);
    }
    return created;
  }

  async function adjustLogPortion(id: string, portionMultiplier: number) {
    const updated = await run(busy, 'Não foi possível ajustar a porção.', () =>
      patch<MealLogItem>(`/nutrition/logs/${encodeURIComponent(id)}`, { portionMultiplier }),
    );
    if (updated) await loadDayData(selectedDate.value);
    return updated;
  }

  async function deleteMealLog(id: string) {
    const res = await run(busy, 'Não foi possível remover o registro.', () =>
      remove<{ deleted: true }>(`/nutrition/logs/${encodeURIComponent(id)}`),
    );
    if (res) await loadDayData(selectedDate.value);
    return res;
  }

  function clearParsedDraft() {
    parsedDraft.value = null;
  }

  return {
    selectedDate,
    dayLogs,
    dailySummary,
    weeklyMicros,
    foodResults,
    foodAttribution,
    barcodeResult,
    parsedDraft,
    busy,
    notice,
    error,
    loadDayData,
    stepDate,
    searchFoods,
    lookupBarcode,
    saveCustomFood,
    parseFreeText,
    confirmMealLog,
    logFromPlannedSlot,
    adjustLogPortion,
    deleteMealLog,
    clearParsedDraft,
  };
}
