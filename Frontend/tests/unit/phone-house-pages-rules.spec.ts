import { describe, expect, it } from 'vitest';
import type { PeriWorkoutMealHint } from '~/features/home/health-review.types';
import type {
  HealthProfile,
  MacroTargetRanges,
  MealLogItem,
  MealPlanSlot,
  NutritionRecipe,
  WeeklyMealPlan,
} from '~/features/home/kitchen.types';
import {
  addWords,
  buildTargets,
  cloneRanges,
  dayTitle,
  findRecipes,
  macroBars,
  mealRows,
  missingMeal,
  parseNumber,
  planGrid,
  portionText,
  recipeSteps,
  recipeTags,
  slotForHint,
  targetsLine,
} from '~/features/home/phoneHousePages';
import { foodOf } from '~/features/home/phoneKitchen';

const TODAY = '2026-12-30';
const slot = (date: string, slotKey: string, plannedMinute: number, over = {}) =>
  ({
    id: `${date}:${slotKey}`,
    date,
    slotKey,
    label: slotKey,
    plannedMinute,
    status: 'planned',
    ...over,
  }) as unknown as MealPlanSlot;
const planOf = (slots: MealPlanSlot[]) => ({ weekStart: '2026-12-28', slots }) as WeeklyMealPlan;
const range = (min: number | null, max: number | null) => ({ min, max });

describe('regras das páginas da Casa no celular', () => {
  it('lê o número escrito à brasileira e recusa o que não é número', () => {
    expect(['2,5', ' 80 ', '0'].map(parseNumber)).toEqual([2.5, 80, 0]);
    expect(['', '  ', 'abc', '-3', '1,2,3'].map(parseNumber)).toEqual([null, null, null, null, null]);
  });

  it('dá o nome do dia, com hoje, ontem e amanhã', () => {
    expect(dayTitle(TODAY, TODAY)).toBe('Hoje, quarta 30');
    expect(dayTitle('2026-12-29', TODAY)).toBe('Ontem, terça 29');
    expect(dayTitle('2027-01-02', TODAY)).toBe('Sábado 2');
  });

  it('monta a grade da semana na ordem do relógio, com buraco onde não há refeição', () => {
    const grid = planGrid(
      planOf([slot(TODAY, 'dinner', 1200), slot(TODAY, 'lunch', 750), slot('2026-12-28', 'lunch', 720)]),
      TODAY,
    );
    expect(grid.columns.map((column) => column.key)).toEqual(['lunch', 'dinner']);
    expect(grid.rows).toHaveLength(7);
    expect(grid.rows[0]).toMatchObject({ past: true, today: false });
    expect(grid.rows[0]!.meals.map((meal) => meal?.id ?? null)).toEqual(['2026-12-28:lunch', null]);
    expect(grid.rows[2]).toMatchObject({ past: false, today: true });
    expect(planGrid(null, TODAY).rows).toEqual([]);
  });

  it('põe o que comi e a faixa na mesma barra, sem passar da largura', () => {
    const item = (eaten: number, target = range(null, null)) => ({ eaten, planned: 0, target });
    const bars = macroBars({
      kcal: item(5000, range(2000, 2500)),
      proteinG: item(100, range(130, 160)),
      carbsG: item(250, range(240, null)),
      fatG: item(12.4),
      fiberG: item(0),
    } as never);
    expect(bars.map((bar) => bar.goal)).toEqual(['até 2.500', 'de 130', 'na faixa', '', '']);
    expect(bars.map((bar) => bar.value)).toEqual(['5.000', '100 g', '250 g', '12 g', '0 g']);
    expect(bars[2]!.band!.to).toBe(100);
    expect(bars[3]!.band).toBeNull();
    for (const bar of bars) expect(bar.eaten).toBeLessThanOrEqual(100);
    expect(bars[0]!.band!.to).toBeLessThan(bars[0]!.eaten);
  });

  it('junta as refeições do dia e o que foi comido por fora', () => {
    const lunch = slot(TODAY, 'lunch', 750);
    const logs = [
      { id: 'a', slotId: lunch.id },
      { id: 'b', slotId: null },
      { id: 'c', slotId: 'refeição que saiu do cardápio' },
    ] as unknown as MealLogItem[];
    expect(mealRows([lunch], logs).map((row) => [row.kind, row.log?.id])).toEqual([
      ['slot', 'a'],
      ['log', 'b'],
      ['log', 'c'],
    ]);
    expect([0.5, 1, 1.5, 2].map(portionText)).toEqual([
      'metade',
      'uma porção',
      'uma e meia',
      '2 porções',
    ]);
  });

  it('acha a receita sem acento, pelo ingrediente e pelo tipo', () => {
    const recipe = (title: string, over = {}) =>
      ({ id: title, title, ingredients: [], tags: [], ...over }) as unknown as NutritionRecipe;
    const all = [
      recipe('Sopa de abóbora', { canFreeze: true }),
      recipe('Omelete', { ingredients: [{ name: 'Brócolis' }], isPlanB: true }),
    ];
    const ids = (text: string, filter: 'all' | 'planB' | 'freeze') =>
      findRecipes(all, text, filter).map((item) => item.title);
    expect(ids('ABOBORA', 'all')).toEqual(['Sopa de abóbora']);
    expect(ids('brocolis', 'all')).toEqual(['Omelete']);
    expect(ids('', 'freeze')).toEqual(['Sopa de abóbora']);
    expect(ids('sopa', 'planB')).toEqual([]);
  });

  it('numera o preparo uma vez só e diz como o prato se guarda', () => {
    expect(recipeSteps('1. Corte\n\n 2) Cozinhe \n3 ovos na panela')).toEqual([
      'Corte',
      'Cozinhe',
      '3 ovos na panela',
    ]);
    expect(
      recipeTags({
        portable: true,
        shelfLifeDays: 1,
        canFreeze: true,
        freezerDays: 60,
      } as NutritionRecipe),
    ).toEqual(['Marmita', 'Geladeira: 1 dia', 'Congelador: 60 dias']);
  });

  it('desenha o prato pelo nome', () => {
    expect(foodOf('Macarrão com atum')).toBe('pasta');
    expect(foodOf('Sanduíche natural')).toBe('sandwich');
    expect(foodOf('Comida da vó')).toBeNull();
  });

  it('acha a refeição que resolve a falta perto do treino', () => {
    const hint = (over = {}) =>
      ({
        date: TODAY,
        suggestedMinute: 1180,
        suggestedSlotId: null,
        hasPreWorkoutMeal: true,
        hasPostWorkoutMeal: false,
        ...over,
      }) as unknown as PeriWorkoutMealHint;
    const plan = planOf([
      slot(TODAY, 'lunch', 750),
      slot(TODAY, 'snack', 1100, { status: 'done' }),
      slot(TODAY, 'dinner', 1260),
    ]);
    expect(slotForHint(hint(), plan)?.slotKey).toBe('dinner');
    expect(slotForHint(hint({ suggestedSlotId: `${TODAY}:lunch` }), plan)?.slotKey).toBe('lunch');
    expect(slotForHint(hint(), null)).toBeNull();
    expect(missingMeal(hint())).toBe('falta comida depois');
    expect(missingMeal(hint({ hasPreWorkoutMeal: false }))).toBe('falta comida antes e depois');
    expect(missingMeal(hint({ hasPostWorkoutMeal: true }))).toBe('');
  });

  it('junta palavras sem repetir, mesmo com acento ou caixa diferente', () => {
    expect(addWords(['Camarão'], 'camarao, leite , ,LEITE')).toEqual(['Camarão', 'leite']);
  });

  it('as metas de treino e descanso só valem quando têm número', () => {
    const empty = cloneRanges();
    const daily: MacroTargetRanges = { ...cloneRanges(), kcal: range(2000, 2500) };
    const base = { effectiveFrom: TODAY, prescribedBy: ' nutri ' };
    const only = buildTargets({
      ...base,
      defaultRanges: daily,
      trainingDayRanges: empty,
      restDayRanges: empty,
    });
    expect(only).toMatchObject({
      prescribedBy: 'nutri',
      useTrainingDayTargets: false,
      trainingDayRanges: null,
      restDayRanges: null,
    });
    const split = buildTargets({
      ...base,
      defaultRanges: daily,
      trainingDayRanges: daily,
      restDayRanges: empty,
    });
    expect(split).toMatchObject({ useTrainingDayTargets: true, restDayRanges: null });
    expect(targetsLine({ nutritionTargets: only } as HealthProfile)).toBe('2.000 a 2.500 kcal · nutri');
    expect(targetsLine({ nutritionTargets: null } as unknown as HealthProfile)).toContain('Nenhuma');
  });
});
