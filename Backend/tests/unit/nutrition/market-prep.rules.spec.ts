import {
  buildBatchPrepSequence,
  buildEveLogisticsReminders,
  buildShoppingListFromMealPlan,
  classifyPantryExpiry,
  suggestRecipesForExpiringPantry,
  type MarketRecipeLike,
  type PantryItemLike,
} from '../../../src/nutrition/market-prep.rules';
import type { MealPlanSlotData } from '../../../src/nutrition/nutrition.types';

const chickenRecipe: MarketRecipeLike = {
  id: 'rec-1',
  title: 'Frango com brócolis',
  servings: 2,
  prepMinutes: 30,
  shelfLifeDays: 2,
  freezerDays: 60,
  canFreeze: true,
  portable: true,
  ingredients: [
    { name: 'Peito de frango', quantity: 400, unit: 'g', aisle: 'meat' },
    { name: 'Brócolis', quantity: 200, unit: 'g', aisle: 'produce' },
  ],
};

function makeSlot(overrides: Partial<MealPlanSlotData>): MealPlanSlotData {
  return {
    id: '2026-12-28_lunch',
    date: '2026-12-28',
    dayOfWeek: 1,
    slotKey: 'lunch',
    label: 'Almoço',
    plannedMinute: 750,
    location: 'work',
    availableMinutes: 45,
    canReheat: true,
    routineHint: null,
    recipeId: 'rec-1',
    mealTitle: 'Frango com brócolis',
    servings: 1,
    planBRecipeId: null,
    planBTitle: '',
    activeChoice: 'primary',
    status: 'planned',
    notes: '',
    ...overrides,
  };
}

describe('market-prep.rules (Fase 19 — Fatia 2)', () => {
  it('classifica validade da despensa e sugere receitas com itens vencendo logo', () => {
    expect(classifyPantryExpiry('2026-12-29', '2026-12-30')).toEqual({
      state: 'expired',
      daysLeft: -1,
    });
    expect(classifyPantryExpiry('2027-01-01', '2026-12-30')).toEqual({
      state: 'expiring_soon',
      daysLeft: 2,
    });
    expect(classifyPantryExpiry('2027-01-10', '2026-12-30')).toEqual({
      state: 'ok',
      daysLeft: 11,
    });

    const pantry: PantryItemLike[] = [
      {
        id: 'p1',
        name: 'Brócolis',
        quantity: 150,
        unit: 'g',
        aisle: 'produce',
        status: 'in_stock',
        storageLocation: 'fridge',
        expiresOn: '2026-12-31',
      },
    ];

    const suggestions = suggestRecipesForExpiringPantry(pantry, [chickenRecipe], '2026-12-30');
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      recipeId: 'rec-1',
      matchedIngredients: ['Brócolis'],
    });
  });

  it('gera lista de compras somada por ingrediente, separada por setor e descontando a despensa', () => {
    const slots = [
      makeSlot({ id: '2026-12-28_lunch', date: '2026-12-28', servings: 2 }),
      makeSlot({ id: '2026-12-29_lunch', date: '2026-12-29', servings: 2 }),
    ];
    // 2 receitas x 400g = 800g frango; 2 x 200g = 400g brócolis
    const pantry: PantryItemLike[] = [
      {
        id: 'p1',
        name: 'Peito de frango',
        quantity: 300,
        unit: 'g',
        aisle: 'meat',
        status: 'in_stock',
        storageLocation: 'fridge',
        expiresOn: null,
      },
      {
        id: 'p2',
        name: 'Brócolis',
        quantity: 500,
        unit: 'g',
        aisle: 'produce',
        status: 'in_stock',
        storageLocation: 'fridge',
        expiresOn: null,
      },
    ];

    const items = buildShoppingListFromMealPlan(slots, [chickenRecipe], pantry, [
      {
        id: 'manual_1',
        name: 'Café',
        quantity: 1,
        unit: 'pct',
        aisle: 'pantry',
        neededQuantity: 1,
        pantryDeducted: 0,
        checked: false,
        manual: true,
        recipeTitles: [],
        addedToPantry: false,
      },
    ]);

    // Brócolis totalmente coberto pela despensa -> não entra na compra
    expect(items.find((i) => i.name === 'Brócolis')).toBeUndefined();

    const chicken = items.find((i) => i.name === 'Peito de frango');
    expect(chicken).toMatchObject({
      aisle: 'meat',
      neededQuantity: 800,
      pantryDeducted: 300,
      quantity: 500,
      unit: 'g',
    });

    // Item manual preservado
    expect(items.find((i) => i.id === 'manual_1')).toBeDefined();
  });

  it('divide porções entre geladeira e congelador no Dia de Cozinhar e cria lembretes na véspera', () => {
    const prepDate = '2026-12-27';
    const slots = [
      // 1 dia após preparo (<= shelfLifeDays 2) -> geladeira
      makeSlot({ id: '2026-12-28_lunch', date: '2026-12-28', location: 'work', servings: 1 }),
      // 4 dias após preparo (> shelfLifeDays 2 e canFreeze: true) -> congelador + lembrete descongelar!
      makeSlot({ id: '2026-12-31_lunch', date: '2026-12-31', location: 'home', servings: 1 }),
    ];

    const { steps, suggestedMinutes } = buildBatchPrepSequence(prepDate, slots, [chickenRecipe]);
    expect(suggestedMinutes).toBeGreaterThanOrEqual(30);
    const portionStep = steps.find((s) => s.phase === 'portion');
    expect(portionStep).toMatchObject({
      fridgePortions: 1,
      freezerPortions: 1,
    });

    const reminders = buildEveLogisticsReminders(
      '2026-12-28',
      prepDate,
      slots,
      [chickenRecipe],
      [
        {
          id: 'auto_frango',
          name: 'Peito de frango',
          quantity: 500,
          unit: 'g',
          aisle: 'meat',
          neededQuantity: 500,
          pantryDeducted: 0,
          checked: false,
          manual: false,
          recipeTitles: ['Frango com brócolis'],
          addedToPantry: false,
        },
      ],
    );

    expect(reminders.some((r) => r.kind === 'buy_missing' && r.remindDate === '2026-12-26')).toBe(true);
    expect(reminders.some((r) => r.kind === 'thaw' && r.remindDate === '2026-12-30')).toBe(true);
    expect(reminders.some((r) => r.kind === 'pack_meal' && r.remindDate === '2026-12-27')).toBe(true);
  });
});
