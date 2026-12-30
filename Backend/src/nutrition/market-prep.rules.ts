import { addDays, isDayKey } from '../routine/routine.util';
import type { GroceryAisle, MealPlanSlotData, RecipeIngredient } from './nutrition.types';
import type { BatchPrepStepData, KitchenReminderData } from './schemas/batch-prep-plan.schema';
import type { PantryLocation, PantryStatus } from './schemas/pantry-item.schema';
import type { ShoppingListItemData } from './schemas/shopping-list.schema';

export type PantryExpiryState = 'expired' | 'expiring_soon' | 'ok' | 'none';

export interface PantryItemLike {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  aisle: GroceryAisle;
  status: PantryStatus;
  storageLocation: PantryLocation;
  expiresOn: string | null;
}

export interface MarketRecipeLike {
  id: string;
  title: string;
  servings: number;
  prepMinutes: number;
  shelfLifeDays: number | null;
  freezerDays: number | null;
  canFreeze: boolean;
  portable: boolean;
  ingredients: readonly RecipeIngredient[];
}

export interface ExpiringRecipeSuggestion {
  recipeId: string;
  recipeTitle: string;
  matchedIngredients: string[];
  prepMinutes: number;
}

const DAY_MS = 86_400_000;

function normalizeKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function roundQty(value: number): number {
  return Math.round(value * 100) / 100;
}

export function daysUntilDate(targetDate: string, todayKey: string): number | null {
  if (!isDayKey(targetDate) || !isDayKey(todayKey)) return null;
  const targetMs = Date.parse(`${targetDate}T12:00:00.000Z`);
  const todayMs = Date.parse(`${todayKey}T12:00:00.000Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((targetMs - todayMs) / DAY_MS);
}

/** Classifica a validade de um item da despensa (alerta até 3 dias antes de vencer). */
export function classifyPantryExpiry(
  expiresOn: string | null,
  todayKey: string,
): { state: PantryExpiryState; daysLeft: number | null } {
  if (!expiresOn) return { state: 'none', daysLeft: null };
  const daysLeft = daysUntilDate(expiresOn, todayKey);
  if (daysLeft === null) return { state: 'none', daysLeft: null };
  if (daysLeft < 0) return { state: 'expired', daysLeft };
  if (daysLeft <= 3) return { state: 'expiring_soon', daysLeft };
  return { state: 'ok', daysLeft };
}

/**
 * Sugere receitas que aproveitam itens da despensa que estão vencendo logo ou acabando (Item 9).
 */
export function suggestRecipesForExpiringPantry(
  pantryItems: readonly PantryItemLike[],
  recipes: readonly MarketRecipeLike[],
  todayKey: string,
): ExpiringRecipeSuggestion[] {
  const priorityItems = pantryItems.filter((item) => {
    if (item.status === 'out') return false;
    const { state } = classifyPantryExpiry(item.expiresOn, todayKey);
    return state === 'expiring_soon' || state === 'expired' || item.status === 'low';
  });
  if (priorityItems.length === 0) return [];

  const priorityTokens = priorityItems.map((item) => ({
    name: item.name,
    key: normalizeKey(item.name),
  }));

  const suggestions: ExpiringRecipeSuggestion[] = [];
  for (const recipe of recipes) {
    const matched = new Set<string>();
    for (const ing of recipe.ingredients) {
      const ingKey = normalizeKey(ing.name);
      if (!ingKey) continue;
      for (const p of priorityTokens) {
        if (p.key && (ingKey.includes(p.key) || p.key.includes(ingKey))) {
          matched.add(p.name);
        }
      }
    }
    if (matched.size > 0) {
      suggestions.push({
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        matchedIngredients: [...matched],
        prepMinutes: recipe.prepMinutes,
      });
    }
  }

  return suggestions.sort(
    (a, b) => b.matchedIngredients.length - a.matchedIngredients.length || a.prepMinutes - b.prepMinutes,
  );
}

interface AggregatedIngredient {
  id: string;
  name: string;
  unit: string;
  aisle: GroceryAisle;
  neededQuantity: number;
  recipeTitles: Set<string>;
}

/**
 * Gera a lista de compras somada por ingrediente + unidade, separada por setor
 * e já descontando o que há em estoque na despensa (Item 8).
 */
export function buildShoppingListFromMealPlan(
  slots: readonly MealPlanSlotData[],
  recipes: readonly MarketRecipeLike[],
  pantryItems: readonly PantryItemLike[],
  previousItems: readonly ShoppingListItemData[] = [],
): ShoppingListItemData[] {
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const aggregated = new Map<string, AggregatedIngredient>();

  for (const slot of slots) {
    if (slot.status === 'skipped') continue;
    const chosenId = slot.activeChoice === 'planB' ? slot.planBRecipeId : slot.recipeId;
    if (!chosenId) continue;
    const recipe = recipeById.get(chosenId);
    if (!recipe || recipe.ingredients.length === 0) continue;

    const factor = Math.max(0.25, slot.servings) / Math.max(1, recipe.servings);
    for (const ing of recipe.ingredients) {
      const nameKey = normalizeKey(ing.name);
      const unitKey = normalizeKey(ing.unit || 'un');
      if (!nameKey) continue;
      const key = `${nameKey}::${unitKey}`;
      const scaled = Math.max(0, ing.quantity * factor);
      const current = aggregated.get(key);
      if (current) {
        current.neededQuantity += scaled;
        current.recipeTitles.add(recipe.title);
      } else {
        aggregated.set(key, {
          id: `auto_${key.replace(/[^a-z0-9_]+/g, '_').slice(0, 64)}`,
          name: ing.name.trim(),
          unit: (ing.unit || 'un').trim(),
          aisle: ing.aisle,
          neededQuantity: scaled,
          recipeTitles: new Set([recipe.title]),
        });
      }
    }
  }

  // Mapa da despensa disponível por ingrediente + unidade (só itens com status != 'out')
  const pantryStock = new Map<string, number>();
  for (const p of pantryItems) {
    if (p.status === 'out' || p.quantity <= 0) continue;
    const key = `${normalizeKey(p.name)}::${normalizeKey(p.unit || 'un')}`;
    pantryStock.set(key, (pantryStock.get(key) ?? 0) + p.quantity);
  }

  const prevById = new Map(previousItems.map((i) => [i.id, i]));
  const result: ShoppingListItemData[] = [];

  for (const [key, agg] of aggregated.entries()) {
    const needed = roundQty(agg.neededQuantity);
    const available = roundQty(pantryStock.get(key) ?? 0);
    const deducted = roundQty(Math.min(needed, available));
    const toBuy = roundQty(Math.max(0, needed - deducted));
    if (toBuy <= 0) continue;

    const prev = prevById.get(agg.id);
    result.push({
      id: agg.id,
      name: agg.name,
      quantity: toBuy,
      unit: agg.unit,
      aisle: agg.aisle,
      neededQuantity: needed,
      pantryDeducted: deducted,
      checked: prev?.checked === true,
      manual: false,
      recipeTitles: [...agg.recipeTitles].sort(),
      addedToPantry: prev?.addedToPantry === true,
    });
  }

  // Preserva itens manuais adicionados pelo usuário
  for (const item of previousItems) {
    if (item.manual) result.push({ ...item });
  }

  return result.sort((a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name));
}

interface RecipeBatchSummary {
  recipe: MarketRecipeLike;
  totalServings: number;
  fridgePortions: number;
  freezerPortions: number;
  dates: string[];
}

function summarizeRecipesForBatch(
  prepDate: string,
  slots: readonly MealPlanSlotData[],
  recipes: readonly MarketRecipeLike[],
): RecipeBatchSummary[] {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const groups = new Map<string, RecipeBatchSummary>();

  for (const slot of slots) {
    if (slot.status === 'skipped') continue;
    const chosenId = slot.activeChoice === 'planB' ? slot.planBRecipeId : slot.recipeId;
    if (!chosenId) continue;
    const recipe = byId.get(chosenId);
    if (!recipe) continue;

    const daysAfterPrep = daysUntilDate(slot.date, prepDate) ?? 0;
    const fridgeLimit = recipe.shelfLifeDays ?? 3;
    const goesToFreezer = recipe.canFreeze && daysAfterPrep > fridgeLimit;

    let entry = groups.get(recipe.id);
    if (!entry) {
      entry = {
        recipe,
        totalServings: 0,
        fridgePortions: 0,
        freezerPortions: 0,
        dates: [],
      };
      groups.set(recipe.id, entry);
    }
    const qty = Math.max(0.5, slot.servings);
    entry.totalServings += qty;
    if (goesToFreezer) entry.freezerPortions += qty;
    else entry.fridgePortions += qty;
    if (!entry.dates.includes(slot.date)) entry.dates.push(slot.date);
  }

  return [...groups.values()].sort((a, b) => b.recipe.prepMinutes - a.recipe.prepMinutes);
}

/**
 * Monta a sequência ordenada do Dia de Cozinhar (pré-preparo -> cozimento -> porcionamento
 * geladeira/congelador -> armazenamento) e a duração sugerida do bloco (Item 10).
 */
export function buildBatchPrepSequence(
  prepDate: string,
  slots: readonly MealPlanSlotData[],
  recipes: readonly MarketRecipeLike[],
  previousSteps: readonly BatchPrepStepData[] = [],
): { steps: BatchPrepStepData[]; suggestedMinutes: number } {
  const summaries = summarizeRecipesForBatch(prepDate, slots, recipes);
  const doneById = new Map(previousSteps.map((s) => [s.id, s.done]));
  const steps: BatchPrepStepData[] = [];
  let order = 1;

  if (summaries.length === 0) {
    return { steps: [], suggestedMinutes: 60 };
  }

  // 1. Pré-preparo (mise en place)
  const miseId = 'step_mise_en_place';
  const miseMinutes = Math.min(45, Math.max(10, summaries.length * 8));
  steps.push({
    id: miseId,
    order: order++,
    recipeId: null,
    recipeTitle: 'Pré-preparo geral',
    phase: 'mise_en_place',
    instruction: `Separar potes, lavar vegetais e organizar ingredientes de ${summaries.map((s) => s.recipe.title).join(', ')}.`,
    estimatedMinutes: miseMinutes,
    fridgePortions: 0,
    freezerPortions: 0,
    done: doneById.get(miseId) === true,
  });

  // 2. Cozimento (do mais demorado para o mais rápido)
  for (const s of summaries) {
    const id = `step_cook_${s.recipe.id}`;
    const cookMinutes = Math.max(10, Math.round(s.recipe.prepMinutes));
    steps.push({
      id,
      order: order++,
      recipeId: s.recipe.id,
      recipeTitle: s.recipe.title,
      phase: 'cook',
      instruction: `Preparar ${s.recipe.title} para ${roundQty(s.totalServings)} porção(ões) da semana.`,
      estimatedMinutes: cookMinutes,
      fridgePortions: roundQty(s.fridgePortions),
      freezerPortions: roundQty(s.freezerPortions),
      done: doneById.get(id) === true,
    });
  }

  // 3. Porcionamento (geladeira vs. congelador)
  for (const s of summaries) {
    const id = `step_portion_${s.recipe.id}`;
    const fridge = roundQty(s.fridgePortions);
    const freezer = roundQty(s.freezerPortions);
    const parts: string[] = [];
    if (fridge > 0) parts.push(`${fridge} para geladeira`);
    if (freezer > 0) parts.push(`${freezer} para congelador`);
    steps.push({
      id,
      order: order++,
      recipeId: s.recipe.id,
      recipeTitle: s.recipe.title,
      phase: 'portion',
      instruction: `Porcionar ${s.recipe.title}: ${parts.join(' e ') || 'pronto para servir'}.`,
      estimatedMinutes: 5,
      fridgePortions: fridge,
      freezerPortions: freezer,
      done: doneById.get(id) === true,
    });
  }

  // 4. Etiquetar e guardar
  const storeId = 'step_store_cleanup';
  steps.push({
    id: storeId,
    order: order++,
    recipeId: null,
    recipeTitle: 'Etiquetar e guardar',
    phase: 'store',
    instruction:
      'Esperar amornar, etiquetar com o dia da semana, guardar no congelador/geladeira e limpar a bancada.',
    estimatedMinutes: 15,
    fridgePortions: 0,
    freezerPortions: 0,
    done: doneById.get(storeId) === true,
  });

  const rawMinutes = steps.reduce((sum, s) => sum + s.estimatedMinutes, 0);
  // Cozinhar em paralelo economiza ~20% quando há 2+ receitas
  const effective = summaries.length >= 2 ? Math.round(rawMinutes * 0.8) : rawMinutes;
  const suggestedMinutes = Math.max(30, Math.min(240, Math.ceil(effective / 15) * 15));

  return { steps, suggestedMinutes };
}

function collectEveSlotAlerts(
  prepDate: string,
  slots: readonly MealPlanSlotData[],
  recipeById: Map<string, MarketRecipeLike>,
): { thawByDate: Map<string, string[]>; packByDate: Map<string, string[]> } {
  const thawByDate = new Map<string, string[]>();
  const packByDate = new Map<string, string[]>();

  for (const slot of slots) {
    if (slot.status === 'skipped') continue;
    const isPlanB = slot.activeChoice === 'planB';
    const chosenId = isPlanB ? slot.planBRecipeId : slot.recipeId;
    const title = (isPlanB ? slot.planBTitle : slot.mealTitle).trim();
    if (!title && !chosenId) continue;

    const recipe = chosenId ? recipeById.get(chosenId) : undefined;
    const daysAfterPrep = daysUntilDate(slot.date, prepDate) ?? 0;
    const fridgeLimit = recipe?.shelfLifeDays ?? 3;
    const needsThaw =
      Boolean(recipe?.canFreeze && daysAfterPrep > fridgeLimit) ||
      /descongel|congelad|freezer/i.test(slot.notes);
    const labelName = title || recipe?.title || slot.label;

    if (needsThaw) {
      thawByDate.set(slot.date, [...(thawByDate.get(slot.date) ?? []), labelName]);
    }
    if (slot.location !== 'home') {
      packByDate.set(slot.date, [...(packByDate.get(slot.date) ?? []), `${slot.label}: ${labelName}`]);
    }
  }
  return { thawByDate, packByDate };
}

/**
 * Gera os lembretes de logística na véspera (Item 11):
 * comprar o que falta, descongelar marmitas e separar a marmita de fora de casa.
 */
export function buildEveLogisticsReminders(
  weekStart: string,
  prepDate: string,
  slots: readonly MealPlanSlotData[],
  recipes: readonly MarketRecipeLike[],
  shoppingItems: readonly ShoppingListItemData[],
  previousReminders: readonly KitchenReminderData[] = [],
): KitchenReminderData[] {
  const prevById = new Map(previousReminders.map((r) => [r.id, r]));
  const recipeById = new Map(recipes.map((r) => [r.id, r]));
  const reminders: KitchenReminderData[] = [];
  const statusOf = (id: string) => prevById.get(id)?.status ?? 'pending';

  const missingCount = shoppingItems.filter((i) => !i.checked).length;
  if (missingCount > 0) {
    const id = `rem_buy_${weekStart}`;
    reminders.push({
      id,
      kind: 'buy_missing',
      title: `Comprar o que falta (${missingCount} ${missingCount === 1 ? 'item' : 'itens'})`,
      detail: 'Confira a lista do Mercado antes do Dia de Cozinhar para não faltar ingrediente.',
      remindDate: addDays(prepDate, -1),
      remindMinute: 18 * 60,
      targetDate: prepDate,
      status: statusOf(id),
    });
  }

  const { thawByDate, packByDate } = collectEveSlotAlerts(prepDate, slots, recipeById);

  for (const [targetDate, meals] of thawByDate.entries()) {
    const id = `rem_thaw_${targetDate}`;
    reminders.push({
      id,
      kind: 'thaw',
      title: `Descongelar marmita para ${targetDate.slice(8, 10)}/${targetDate.slice(5, 7)}`,
      detail: `Passar para a geladeira na véspera: ${meals.join(', ')}.`,
      remindDate: addDays(targetDate, -1),
      remindMinute: 20 * 60,
      targetDate,
      status: statusOf(id),
    });
  }

  for (const [targetDate, meals] of packByDate.entries()) {
    const id = `rem_pack_${targetDate}`;
    reminders.push({
      id,
      kind: 'pack_meal',
      title: `Separar marmita de ${targetDate.slice(8, 10)}/${targetDate.slice(5, 7)}`,
      detail: `Deixar pronto para levar fora de casa: ${meals.join(' · ')}.`,
      remindDate: addDays(targetDate, -1),
      remindMinute: 21 * 60,
      targetDate,
      status: statusOf(id),
    });
  }

  for (const r of previousReminders) {
    if (r.kind === 'custom') reminders.push({ ...r });
  }

  return reminders.sort(
    (a, b) => a.remindDate.localeCompare(b.remindDate) || a.remindMinute - b.remindMinute,
  );
}
