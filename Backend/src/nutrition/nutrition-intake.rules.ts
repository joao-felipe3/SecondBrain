import { addDays } from '../routine/routine.util';
import { mondayOfWeek } from './nutrition.rules';
import { TACO_BRAZIL_FOODS } from './taco-brazil-foods.data';
import type {
  DailyNutritionSummary,
  FoodReferenceItem,
  LoggedFoodItemData,
  MacroComparisonItem,
  MacroRangeStatus,
  MacroTargetRanges,
  MacroTotals,
  MicronutrientTotals,
  NumericRange,
  NutritionTargetSettings,
  RecipeIngredient,
  WeeklyMicronutrientAverage,
  WeeklyMicronutrientsSummary,
} from './nutrition.types';

export const EMPTY_MACROS: MacroTotals = {
  kcal: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
};

export const EMPTY_MICROS: MicronutrientTotals = {
  ironMg: 0,
  calciumMg: 0,
  potassiumMg: 0,
  vitaminCMg: 0,
  vitaminDMcg: 0,
  vitaminB12Mcg: 0,
  magnesiumMg: 0,
  sodiumMg: 0,
};

export const EMPTY_RANGE: NumericRange = { min: null, max: null };

export const EMPTY_TARGET_RANGES: MacroTargetRanges = {
  kcal: { ...EMPTY_RANGE },
  proteinG: { ...EMPTY_RANGE },
  carbsG: { ...EMPTY_RANGE },
  fatG: { ...EMPTY_RANGE },
  fiberG: { ...EMPTY_RANGE },
};

export const MICRO_DISCLAIMER =
  'Média baseada apenas nos dias com registro (dias sem registro ficam como "sem dado"). Este painel é informativo e não aponta deficiências — converse com um nutricionista ou médico para avaliação individual.';

const MICRO_META: ReadonlyArray<{ field: keyof MicronutrientTotals; label: string; unit: string }> = [
  { field: 'ironMg', label: 'Ferro', unit: 'mg' },
  { field: 'calciumMg', label: 'Cálcio', unit: 'mg' },
  { field: 'potassiumMg', label: 'Potássio', unit: 'mg' },
  { field: 'vitaminCMg', label: 'Vitamina C', unit: 'mg' },
  { field: 'vitaminDMcg', label: 'Vitamina D', unit: 'µg' },
  { field: 'vitaminB12Mcg', label: 'Vitamina B12', unit: 'µg' },
  { field: 'magnesiumMg', label: 'Magnésio', unit: 'mg' },
  { field: 'sodiumMg', label: 'Sódio', unit: 'mg' },
];

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function normalizeFoodQuery(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function scaleMacros(per100g: MacroTotals, grams: number): MacroTotals {
  const factor = Math.max(0, grams) / 100;
  return {
    kcal: Math.round(per100g.kcal * factor),
    proteinG: round1(per100g.proteinG * factor),
    carbsG: round1(per100g.carbsG * factor),
    fatG: round1(per100g.fatG * factor),
    fiberG: round1(per100g.fiberG * factor),
  };
}

export function scaleMicros(per100g: MicronutrientTotals, grams: number): MicronutrientTotals {
  const factor = Math.max(0, grams) / 100;
  return {
    ironMg: round1(per100g.ironMg * factor),
    calciumMg: round1(per100g.calciumMg * factor),
    potassiumMg: Math.round(per100g.potassiumMg * factor),
    vitaminCMg: round1(per100g.vitaminCMg * factor),
    vitaminDMcg: round1(per100g.vitaminDMcg * factor),
    vitaminB12Mcg: round1(per100g.vitaminB12Mcg * factor),
    magnesiumMg: round1(per100g.magnesiumMg * factor),
    sodiumMg: Math.round(per100g.sodiumMg * factor),
  };
}

export function sumMacros(list: readonly MacroTotals[]): MacroTotals {
  const out = { ...EMPTY_MACROS };
  for (const item of list) {
    out.kcal += item.kcal;
    out.proteinG += item.proteinG;
    out.carbsG += item.carbsG;
    out.fatG += item.fatG;
    out.fiberG += item.fiberG;
  }
  return {
    kcal: Math.round(out.kcal),
    proteinG: round1(out.proteinG),
    carbsG: round1(out.carbsG),
    fatG: round1(out.fatG),
    fiberG: round1(out.fiberG),
  };
}

export function sumMicros(list: readonly MicronutrientTotals[]): MicronutrientTotals {
  const out = { ...EMPTY_MICROS };
  for (const item of list) {
    out.ironMg += item.ironMg;
    out.calciumMg += item.calciumMg;
    out.potassiumMg += item.potassiumMg;
    out.vitaminCMg += item.vitaminCMg;
    out.vitaminDMcg += item.vitaminDMcg;
    out.vitaminB12Mcg += item.vitaminB12Mcg;
    out.magnesiumMg += item.magnesiumMg;
    out.sodiumMg += item.sodiumMg;
  }
  return {
    ironMg: round1(out.ironMg),
    calciumMg: round1(out.calciumMg),
    potassiumMg: Math.round(out.potassiumMg),
    vitaminCMg: round1(out.vitaminCMg),
    vitaminDMcg: round1(out.vitaminDMcg),
    vitaminB12Mcg: round1(out.vitaminB12Mcg),
    magnesiumMg: round1(out.magnesiumMg),
    sodiumMg: Math.round(out.sodiumMg),
  };
}

export function buildLoggedItemFromFood(
  food: FoodReferenceItem,
  grams: number,
  quantity = 1,
  unitLabel = `${Math.round(grams)} g`,
): LoggedFoodItemData {
  const safeGrams = Math.max(1, Math.min(5000, Math.round(grams)));
  return {
    foodId: food.id,
    name: food.name,
    quantity: Math.max(0.1, round1(quantity)),
    unitLabel,
    grams: safeGrams,
    source: food.source,
    sourceAttribution: food.sourceAttribution,
    reliableMicronutrients: food.reliableMicronutrients,
    macros: scaleMacros(food.per100g, safeGrams),
    micros: scaleMicros(food.microsPer100g, safeGrams),
  };
}

export function findBestCatalogFood(
  query: string,
  catalog: readonly FoodReferenceItem[] = TACO_BRAZIL_FOODS,
): FoodReferenceItem | null {
  const norm = normalizeFoodQuery(query);
  if (!norm) return null;

  let best: { item: FoodReferenceItem; score: number } | null = null;
  for (const item of catalog) {
    const nameNorm = normalizeFoodQuery(item.name);
    const aliases = (item.aliases ?? []).map(normalizeFoodQuery);

    let score = 0;
    if (nameNorm === norm || aliases.includes(norm)) score = 100;
    else if (aliases.some((a) => norm.includes(a) && a.length >= 3)) score = 80;
    else if (nameNorm.includes(norm) && norm.length >= 3) score = 70;
    else if (norm.includes(nameNorm)) score = 65;

    if (score > 0 && (!best || score > best.score)) {
      best = { item, score };
    }
  }
  return best?.item ?? null;
}

function estimateIngredientGrams(ing: RecipeIngredient, food: FoodReferenceItem): number {
  const unit = normalizeFoodQuery(ing.unit);
  const qty = Math.max(0.1, Number(ing.quantity) || 1);
  if (unit === 'g' || unit === 'grama' || unit === 'gramas' || unit === 'ml') return qty;
  if (unit === 'kg' || unit === 'l') return qty * 1000;
  const measure = food.householdMeasures.find((m) => normalizeFoodQuery(m.label).includes(unit));
  if (measure) return qty * measure.grams;
  return qty * (food.householdMeasures[0]?.grams ?? 100);
}

/** Estima itens nutricionais por porção de uma receita casando ingredientes com a base TACO. */
export function estimateRecipeServingItems(
  recipe: { title: string; servings: number; ingredients: readonly RecipeIngredient[] },
  portionMultiplier = 1,
  catalog: readonly FoodReferenceItem[] = TACO_BRAZIL_FOODS,
): LoggedFoodItemData[] {
  const servings = Math.max(1, Number(recipe.servings) || 1);
  const mult = Math.max(0.25, Math.min(5, portionMultiplier));
  const out: LoggedFoodItemData[] = [];

  for (const ing of recipe.ingredients) {
    const food = findBestCatalogFood(ing.name, catalog);
    if (!food) continue;
    const totalGrams = estimateIngredientGrams(ing, food);
    const perServingGrams = Math.max(5, Math.round((totalGrams / servings) * mult));
    out.push(buildLoggedItemFromFood(food, perServingGrams, mult, `${perServingGrams} g`));
  }

  if (out.length === 0) {
    const direct = findBestCatalogFood(recipe.title, catalog);
    if (direct) {
      const baseGrams = (direct.householdMeasures[0]?.grams ?? 150) * mult;
      out.push(buildLoggedItemFromFood(direct, baseGrams, mult, `${Math.round(baseGrams)} g`));
    }
  }
  return out;
}

/**
 * Parser determinístico em português brasileiro para texto livre ("2 ovos e 1 pão francês") — Item 16.
 * Usado quando a IA está desligada por privacidade ou indisponível; nunca salva sem confirmação.
 */
export function parseBrazilianMealText(
  rawText: string,
  catalog: readonly FoodReferenceItem[] = TACO_BRAZIL_FOODS,
): LoggedFoodItemData[] {
  const safe = rawText.slice(0, 400);
  const parts = safe
    .split(/[,;\n+]|\be\b|\bcom\b/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2)
    .slice(0, 12);

  const items: LoggedFoodItemData[] = [];
  for (const segment of parts) {
    const parsed = parseSingleMealSegment(segment, catalog);
    if (parsed) items.push(parsed);
  }
  return items;
}

function parseSingleMealSegment(
  segment: string,
  catalog: readonly FoodReferenceItem[],
): LoggedFoodItemData | null {
  const clean = segment.slice(0, 80).trim();
  const numToken =
    /^(\d{1,4}(?:[.,]\d{1,2})?)\s*(g|gramas|ml|colher(?:es)?|xicara(?:s)?|xícara(?:s)?|fatia(?:s)?|concha(?:s)?|un|unidade(?:s)?)?\b/i.exec(
      clean,
    );
  const qty = numToken ? Number(numToken[1].replace(',', '.')) : 1;
  const rawUnit = numToken?.[2] ? normalizeFoodQuery(numToken[2]) : '';
  const foodText = numToken
    ? clean
        .slice(numToken[0].length)
        .replace(/^de\s+/i, '')
        .trim()
    : clean;

  const matched = findBestCatalogFood(foodText || clean, catalog);
  if (!matched) return null;

  let grams: number;
  let unitLabel: string;
  if (rawUnit === 'g' || rawUnit === 'gramas' || rawUnit === 'ml') {
    grams = qty;
    unitLabel = `${Math.round(qty)} ${rawUnit === 'ml' ? 'ml' : 'g'}`;
  } else if (rawUnit) {
    const hit = matched.householdMeasures.find((m) =>
      normalizeFoodQuery(m.label).includes(rawUnit.slice(0, 4)),
    );
    const unitGrams = hit?.grams ?? matched.householdMeasures[0]?.grams ?? 100;
    grams = qty * unitGrams;
    unitLabel = `${qty}× ${hit?.label ?? rawUnit}`;
  } else {
    const defaultMeasure = matched.householdMeasures[0];
    grams = qty * (defaultMeasure?.grams ?? 100);
    unitLabel = defaultMeasure ? `${qty}× ${defaultMeasure.label}` : `${Math.round(grams)} g`;
  }

  return buildLoggedItemFromFood(matched, grams, qty, unitLabel);
}

/** Resolve qual faixa de metas vale para `date` (dia de treino vs. descanso vs. padrão — Itens 2 e 3). */
export function resolveTargetsForDate(
  targets: NutritionTargetSettings | null | undefined,
  date: string,
  trainingDays: readonly number[],
  hasWorkoutOnDate = false,
): { ranges: MacroTargetRanges; dayMode: 'default' | 'training' | 'rest' } {
  if (!targets) {
    return { ranges: EMPTY_TARGET_RANGES, dayMode: 'default' };
  }
  if (!targets.useTrainingDayTargets) {
    return { ranges: targets.defaultRanges ?? EMPTY_TARGET_RANGES, dayMode: 'default' };
  }
  const dow = new Date(`${date}T12:00:00.000Z`).getUTCDay();
  const isTraining = hasWorkoutOnDate || trainingDays.includes(dow);
  if (isTraining && targets.trainingDayRanges) {
    return { ranges: targets.trainingDayRanges, dayMode: 'training' };
  }
  if (!isTraining && targets.restDayRanges) {
    return { ranges: targets.restDayRanges, dayMode: 'rest' };
  }
  return {
    ranges: targets.defaultRanges ?? EMPTY_TARGET_RANGES,
    dayMode: isTraining ? 'training' : 'rest',
  };
}

function classifyAgainstRange(eaten: number | null, range: NumericRange): MacroRangeStatus {
  if (eaten === null) return 'no_data';
  if (range.min === null && range.max === null) return 'no_target';
  if (range.min !== null && eaten < range.min) return 'below_range';
  if (range.max !== null && eaten > range.max) return 'above_range';
  return 'within_range';
}

function compareMetric(
  planned: number,
  eaten: number | null,
  target: NumericRange,
): MacroComparisonItem {
  return {
    planned,
    eaten,
    target,
    status: classifyAgainstRange(eaten, target),
  };
}

/** Monta painel diário Planejado vs. Comido contra faixas, com "sem dado" em dias vazios (Itens 17 e 19). */
export function buildDailyNutritionSummary(params: {
  date: string;
  plannedSlotsCount: number;
  plannedTotals: MacroTotals;
  loggedMeals: readonly { totals: MacroTotals }[];
  targets: NutritionTargetSettings | null | undefined;
  trainingDays: readonly number[];
  hasWorkoutOnDate?: boolean;
}): DailyNutritionSummary {
  const weekStart = mondayOfWeek(params.date);
  const { ranges, dayMode } = resolveTargetsForDate(
    params.targets,
    params.date,
    params.trainingDays,
    params.hasWorkoutOnDate,
  );
  const hasLogs = params.loggedMeals.length > 0;
  const eaten = hasLogs ? sumMacros(params.loggedMeals.map((m) => m.totals)) : null;

  return {
    date: params.date,
    weekStart,
    status: hasLogs ? 'logged' : 'no_data',
    statusLabel: hasLogs ? 'Registrado' : 'Sem dado',
    dayMode,
    effectiveFrom: params.targets?.effectiveFrom ?? null,
    prescribedBy: params.targets?.prescribedBy ?? '',
    loggedMealsCount: params.loggedMeals.length,
    plannedSlotsCount: params.plannedSlotsCount,
    planned: params.plannedTotals,
    eaten,
    comparison: {
      kcal: compareMetric(params.plannedTotals.kcal, eaten?.kcal ?? null, ranges.kcal),
      proteinG: compareMetric(params.plannedTotals.proteinG, eaten?.proteinG ?? null, ranges.proteinG),
      carbsG: compareMetric(params.plannedTotals.carbsG, eaten?.carbsG ?? null, ranges.carbsG),
      fatG: compareMetric(params.plannedTotals.fatG, eaten?.fatG ?? null, ranges.fatG),
      fiberG: compareMetric(params.plannedTotals.fiberG, eaten?.fiberG ?? null, ranges.fiberG),
    },
  };
}

/**
 * Média semanal de micronutrientes com % de dado confiável e sem apontar deficiência (Itens 18 e 19).
 * Dias sem registro entram como "sem dado" e NÃO entram como zero na média.
 */
export function buildWeeklyMicronutrientsSummary(
  weekStartRaw: string,
  logs: readonly {
    date: string;
    microTotals: MicronutrientTotals;
    items: readonly { reliableMicronutrients: boolean }[];
  }[],
): WeeklyMicronutrientsSummary {
  const weekStart = mondayOfWeek(weekStartRaw);
  const weekEnd = addDays(weekStart, 6);

  const byDate = new Map<string, (typeof logs)[number][]>();
  for (const log of logs) {
    const arr = byDate.get(log.date) ?? [];
    arr.push(log);
    byDate.set(log.date, arr);
  }

  const days: WeeklyMicronutrientsSummary['days'] = [];
  const loggedDayMicros: MicronutrientTotals[] = [];
  let totalItems = 0;
  let reliableItems = 0;

  for (let i = 0; i < 7; i += 1) {
    const date = addDays(weekStart, i);
    const dayLogs = byDate.get(date) ?? [];
    if (dayLogs.length === 0) {
      days.push({ date, status: 'no_data', mealsCount: 0 });
      continue;
    }
    days.push({ date, status: 'logged', mealsCount: dayLogs.length });
    loggedDayMicros.push(sumMicros(dayLogs.map((l) => l.microTotals)));
    for (const l of dayLogs) {
      for (const item of l.items) {
        totalItems += 1;
        if (item.reliableMicronutrients) reliableItems += 1;
      }
    }
  }

  const loggedDaysCount = loggedDayMicros.length;
  const reliableDataPercent = totalItems > 0 ? Math.round((reliableItems / totalItems) * 100) : 0;
  const totalMicros = sumMicros(loggedDayMicros);

  const averages: WeeklyMicronutrientAverage[] = MICRO_META.map((m) => ({
    key: m.field,
    label: m.label,
    unit: m.unit,
    dailyAverage: loggedDaysCount > 0 ? round1(totalMicros[m.field] / loggedDaysCount) : null,
  }));

  const reliabilityNote =
    loggedDaysCount === 0
      ? 'Sem dado registrado nesta semana.'
      : `${reliableDataPercent}% dos itens registrados têm dado confiável de micronutrientes (base TACO). Produtos industrializados e estimativas costumam omitir micronutrientes no rótulo.`;

  return {
    weekStart,
    weekEnd,
    loggedDaysCount,
    totalDays: 7,
    reliableDataPercent,
    reliabilityNote,
    disclaimer: MICRO_DISCLAIMER,
    days,
    averages,
  };
}
