import {
  buildDailyNutritionSummary,
  buildLoggedItemFromFood,
  buildWeeklyMicronutrientsSummary,
  EMPTY_MACROS,
  estimateRecipeServingItems,
  findBestCatalogFood,
  MICRO_DISCLAIMER,
  parseBrazilianMealText,
  resolveTargetsForDate,
} from '../../../src/nutrition/nutrition-intake.rules';
import { TACO_ATTRIBUTION, TACO_BRAZIL_FOODS } from '../../../src/nutrition/taco-brazil-foods.data';
import type { NutritionTargetSettings } from '../../../src/nutrition/nutrition.types';

const sampleTargets: NutritionTargetSettings = {
  effectiveFrom: '2026-12-28',
  prescribedBy: 'Nutricionista Ana',
  defaultRanges: {
    kcal: { min: 2000, max: 2300 },
    proteinG: { min: 130, max: 160 },
    carbsG: { min: 220, max: 280 },
    fatG: { min: 55, max: 75 },
    fiberG: { min: 25, max: 40 },
  },
  useTrainingDayTargets: true,
  trainingDayRanges: {
    kcal: { min: 2300, max: 2600 },
    proteinG: { min: 140, max: 170 },
    carbsG: { min: 270, max: 330 },
    fatG: { min: 55, max: 75 },
    fiberG: { min: 25, max: 40 },
  },
  restDayRanges: {
    kcal: { min: 1850, max: 2100 },
    proteinG: { min: 130, max: 160 },
    carbsG: { min: 180, max: 230 },
    fatG: { min: 60, max: 80 },
    fiberG: { min: 25, max: 40 },
  },
};

describe('nutrition-intake.rules (Fase 19 — Fatia 5)', () => {
  it('inclui base brasileira TACO (NEPA/UNICAMP) com medidas caseiras e atribuição explícita', () => {
    expect(TACO_BRAZIL_FOODS.length).toBeGreaterThanOrEqual(30);
    const arroz = findBestCatalogFood('arroz branco');
    expect(arroz?.source).toBe('taco_unicamp');
    expect(arroz?.sourceAttribution).toBe(TACO_ATTRIBUTION);
    expect(arroz?.householdMeasures.length).toBeGreaterThan(0);
    expect(arroz?.reliableMicronutrients).toBe(true);
  });

  it('interpreta texto livre brasileiro ("2 ovos e 1 pão francês") usando medidas caseiras da TACO', () => {
    const items = parseBrazilianMealText('2 ovos e 1 pão francês com café');
    expect(items.length).toBe(3);
    expect(items[0]?.name).toContain('Ovo');
    expect(items[0]?.grams).toBe(100);
    expect(items[1]?.name).toContain('Pão francês');
    expect(items[1]?.grams).toBe(50);
    expect(items[2]?.name).toContain('Café');

    const gramsItems = parseBrazilianMealText('150g de frango, 3 colheres de arroz');
    expect(gramsItems[0]?.grams).toBe(150);
    expect(gramsItems[1]?.grams).toBe(75);
  });

  it('estima macros por porção de receita a partir dos ingredientes', () => {
    const items = estimateRecipeServingItems(
      {
        title: 'Prato feito',
        servings: 2,
        ingredients: [
          { name: 'Peito de frango', quantity: 300, unit: 'g', aisle: 'meat' },
          { name: 'Arroz branco', quantity: 200, unit: 'g', aisle: 'pantry' },
        ],
      },
      1,
    );
    expect(items).toHaveLength(2);
    expect(items[0]?.grams).toBe(150);
    expect(items[1]?.grams).toBe(100);
  });

  it('escolhe faixa de dia de treino vs. dia de descanso (Itens 2 e 3)', () => {
    // 2026-12-28 é segunda-feira (dow = 1, dia de treino)
    const trainingRes = resolveTargetsForDate(sampleTargets, '2026-12-28', [1, 3, 5]);
    expect(trainingRes.dayMode).toBe('training');
    expect(trainingRes.ranges.kcal.min).toBe(2300);

    // 2026-12-29 é terça-feira (dow = 2, dia de descanso)
    const restRes = resolveTargetsForDate(sampleTargets, '2026-12-29', [1, 3, 5]);
    expect(restRes.dayMode).toBe('rest');
    expect(restRes.ranges.kcal.min).toBe(1850);
  });

  it('marca dia sem registro como "sem dado" (nunca zero nem falha) e separa planejado de comido (Itens 17 e 19)', () => {
    const noData = buildDailyNutritionSummary({
      date: '2026-12-29',
      plannedSlotsCount: 4,
      plannedTotals: { kcal: 1950, proteinG: 140, carbsG: 200, fatG: 62, fiberG: 28 },
      loggedMeals: [],
      targets: sampleTargets,
      trainingDays: [1, 3, 5],
    });
    expect(noData.status).toBe('no_data');
    expect(noData.statusLabel).toBe('Sem dado');
    expect(noData.eaten).toBeNull();
    expect(noData.planned.kcal).toBe(1950);
    expect(noData.comparison.kcal.status).toBe('no_data');
    expect(noData.comparison.kcal.eaten).toBeNull();

    const logged = buildDailyNutritionSummary({
      date: '2026-12-28',
      plannedSlotsCount: 4,
      plannedTotals: { kcal: 2400, proteinG: 150, carbsG: 290, fatG: 65, fiberG: 30 },
      loggedMeals: [{ totals: { kcal: 2450, proteinG: 155, carbsG: 295, fatG: 64, fiberG: 32 } }],
      targets: sampleTargets,
      trainingDays: [1, 3, 5],
    });
    expect(logged.status).toBe('logged');
    expect(logged.comparison.kcal.status).toBe('within_range');
    expect(logged.comparison.proteinG.status).toBe('within_range');
  });

  it('calcula média semanal de micronutrientes ignorando dias "sem dado" e informa % confiável sem apontar deficiência (Item 18)', () => {
    const feijao = findBestCatalogFood('feijão carioca')!;
    const tacoItem = buildLoggedItemFromFood(feijao, 200, 1, '200 g');
    const unverifiedItem = {
      ...tacoItem,
      source: 'open_food_facts' as const,
      reliableMicronutrients: false,
    };

    const weekly = buildWeeklyMicronutrientsSummary('2026-12-28', [
      { date: '2026-12-28', microTotals: tacoItem.micros, items: [tacoItem, unverifiedItem] },
      { date: '2026-12-30', microTotals: tacoItem.micros, items: [tacoItem] },
    ]);

    expect(weekly.loggedDaysCount).toBe(2);
    expect(weekly.days.filter((d) => d.status === 'no_data')).toHaveLength(5);
    // 2 de 3 itens têm reliableMicronutrients === true → 67%
    expect(weekly.reliableDataPercent).toBe(67);
    const iron = weekly.averages.find((a) => a.key === 'ironMg');
    // 200g feijão = 2.6mg ferro nos 2 dias registrados → média 2.6 mg/dia (não diluída por 7!)
    expect(iron?.dailyAverage).toBe(2.6);
    expect(weekly.disclaimer).toBe(MICRO_DISCLAIMER);

    const emptyWeek = buildWeeklyMicronutrientsSummary('2026-12-28', []);
    expect(emptyWeek.loggedDaysCount).toBe(0);
    expect(emptyWeek.averages[0]?.dailyAverage).toBeNull();
    expect(EMPTY_MACROS.kcal).toBe(0);
  });
});
