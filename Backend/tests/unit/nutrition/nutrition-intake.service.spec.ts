import { NutritionIntakeService } from '../../../src/nutrition/nutrition-intake.service';

function makeQueryMock<T>(value: T) {
  return {
    sort: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

describe('NutritionIntakeService (Fase 19 — Fatia 5)', () => {
  const sampleProfile = {
    id: 'p1',
    goal: 'maintain',
    goalNote: '',
    allergies: [],
    restrictions: [],
    dislikes: [],
    equipment: [],
    trainingDays: [1, 3, 5],
    defaultMealSlots: [],
    privacy: { allowHealthAi: false },
    numberlessMode: false,
    nutritionTargets: {
      effectiveFrom: '2026-12-28',
      prescribedBy: 'Própria',
      defaultRanges: {
        kcal: { min: 1900, max: 2200 },
        proteinG: { min: 120, max: 150 },
        carbsG: { min: 200, max: 260 },
        fatG: { min: 55, max: 75 },
        fiberG: { min: 25, max: 35 },
      },
      useTrainingDayTargets: false,
      trainingDayRanges: null,
      restDayRanges: null,
    },
  };

  function createService(allowAi = false) {
    const foodModel = {
      find: jest.fn(() => makeQueryMock([])),
      findOne: jest.fn(() => makeQueryMock(null)),
      findOneAndUpdate: jest.fn(() =>
        makeQueryMock({
          _id: '507f1f77bcf86cd799439051',
          name: 'Iogurte grego corrigido',
          category: 'Laticínios',
          barcode: '7891000100103',
          source: 'open_food_facts_edited',
          sourceAttribution: 'Open Food Facts (corrigido manualmente)',
          reliableMicronutrients: false,
          per100g: { kcal: 90, proteinG: 10, carbsG: 6, fatG: 3, fiberG: 0 },
          microsPer100g: {
            ironMg: 0,
            calciumMg: 120,
            potassiumMg: 150,
            vitaminCMg: 0,
            vitaminDMcg: 0,
            vitaminB12Mcg: 0.4,
            magnesiumMg: 10,
            sodiumMg: 45,
          },
          householdMeasures: [{ label: '1 pote (100 g)', grams: 100 }],
        }),
      ),
      create: jest.fn(async (d: Record<string, unknown>) => ({
        toObject: () => ({ _id: '507f1f77bcf86cd799439052', ...d }),
      })),
      deleteMany: jest.fn(() => ({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) })),
    };

    const storedLog = {
      _id: '507f1f77bcf86cd799439061',
      userId: 'u1',
      date: '2026-12-28',
      weekStart: '2026-12-28',
      slotId: '2026-12-28:lunch',
      mealType: 'any',
      title: 'Frango com arroz',
      fromPlannedSlot: true,
      portionMultiplier: 1,
      items: [
        {
          foodId: 'taco-frango-peito',
          name: 'Peito de frango grelhado',
          quantity: 1,
          unitLabel: '150 g',
          grams: 150,
          source: 'taco_unicamp',
          sourceAttribution: 'Tabela TACO (4ª ed., NEPA/UNICAMP)',
          reliableMicronutrients: true,
          macros: { kcal: 239, proteinG: 48, carbsG: 0, fatG: 3.8, fiberG: 0 },
          micros: {
            ironMg: 0.6,
            calciumMg: 10.5,
            potassiumMg: 453,
            vitaminCMg: 0,
            vitaminDMcg: 0.2,
            vitaminB12Mcg: 0.5,
            magnesiumMg: 40.5,
            sodiumMg: 75,
          },
        },
      ],
      totals: { kcal: 239, proteinG: 48, carbsG: 0, fatG: 3.8, fiberG: 0 },
      microTotals: {
        ironMg: 0.6,
        calciumMg: 10.5,
        potassiumMg: 453,
        vitaminCMg: 0,
        vitaminDMcg: 0.2,
        vitaminB12Mcg: 0.5,
        magnesiumMg: 40.5,
        sodiumMg: 75,
      },
      notes: '',
      save: jest.fn().mockResolvedValue(undefined),
      toObject() {
        return { ...this };
      },
    };

    const logModel = {
      find: jest.fn(() => makeQueryMock([storedLog])),
      findOne: jest.fn(() => ({ exec: jest.fn().mockResolvedValue(storedLog) })),
      findOneAndDelete: jest.fn(() => ({ exec: jest.fn().mockResolvedValue(storedLog) })),
      create: jest.fn(async (d: Record<string, unknown>) => ({
        toObject: () => ({ _id: '507f1f77bcf86cd799439061', ...d }),
      })),
      deleteMany: jest.fn(() => ({ exec: jest.fn().mockResolvedValue({ deletedCount: 2 }) })),
    };

    const recipeModel = {
      findOne: jest.fn(() =>
        makeQueryMock({
          _id: '507f1f77bcf86cd799439071',
          title: 'Frango com arroz',
          servings: 1,
          ingredients: [{ name: 'Peito de frango', quantity: 150, unit: 'g', aisle: 'meat' }],
        }),
      ),
      find: jest.fn(() => makeQueryMock([])),
    };

    const planModel = {};

    const nutritionService = {
      getProfile: jest.fn().mockResolvedValue({
        ...sampleProfile,
        privacy: { allowHealthAi: allowAi },
      }),
      getWeekPlan: jest.fn().mockResolvedValue({
        weekStart: '2026-12-28',
        slots: [
          {
            id: '2026-12-28:lunch',
            date: '2026-12-28',
            label: 'Almoço',
            recipeId: '507f1f77bcf86cd799439071',
            mealTitle: 'Frango com arroz',
            servings: 1,
            planBRecipeId: null,
            planBTitle: '',
            activeChoice: 'primary',
          },
        ],
      }),
      updateMealSlot: jest.fn().mockResolvedValue({}),
    };

    const gemini = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify([
          {
            name: 'Ovo cozido',
            grams: 100,
            unitLabel: '2 ovos',
            kcal: 146,
            proteinG: 13.3,
            carbsG: 0.6,
            fatG: 9.5,
            fiberG: 0,
          },
        ]),
      ),
    };

    const service = new NutritionIntakeService(
      foodModel as never,
      logModel as never,
      recipeModel as never,
      planModel as never,
      nutritionService as never,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
      gemini as never,
    );

    return { service, foodModel, logModel, nutritionService, gemini, storedLog };
  }

  it('respeita privacidade da IA por padrão no parse de texto livre e nunca salva automaticamente (Itens 16 e 36)', async () => {
    const { service, gemini, logModel } = createService(false);
    const draft = await service.parseFreeTextMeal('u1', '2 ovos e 1 pão francês');
    expect(draft.requiresConfirmation).toBe(true);
    expect(draft.usedAi).toBe(false);
    expect(draft.aiDisabledByPrivacy).toBe(true);
    expect(draft.items).toHaveLength(2);
    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(logModel.create).not.toHaveBeenCalled();
  });

  it('usa Gemini quando allowHealthAi está ligado, mas ainda exige confirmação (Item 16)', async () => {
    const { service, gemini, logModel } = createService(true);
    const draft = await service.parseFreeTextMeal('u1', '2 ovos');
    expect(draft.requiresConfirmation).toBe(true);
    expect(draft.usedAi).toBe(true);
    expect(gemini.generateContent).toHaveBeenCalledTimes(1);
    expect(logModel.create).not.toHaveBeenCalled();
  });

  it('com outra comida no lugar do prato, calcula pelo que foi escrito e não pela receita', async () => {
    const { service, logModel } = createService(false);
    await service.logFromPlannedSlot('u1', {
      slotId: '2026-12-28:lunch',
      weekStart: '2026-12-28',
      overrideTitle: '2 ovos e 1 pão francês',
    });
    const [saved] = logModel.create.mock.calls[0] as unknown as [
      { title: string; items: Array<{ name: string }> },
    ];
    expect(saved.title).toBe('2 ovos e 1 pão francês');
    expect(saved.items).toHaveLength(2);
    expect(saved.items[0].name.toLowerCase()).toContain('ovo');
  });

  it('registra em 1 toque a partir do cardápio, ajusta porção e retorna resumo diário e semanal', async () => {
    const { service, nutritionService, storedLog } = createService(false);

    const logged = await service.logFromPlannedSlot('u1', {
      slotId: '2026-12-28:lunch',
      weekStart: '2026-12-28',
      portionMultiplier: 1,
    });
    expect(logged.fromPlannedSlot).toBe(true);
    expect(logged.totals.proteinG).toBeGreaterThan(40);
    expect(nutritionService.updateMealSlot).toHaveBeenCalledWith(
      'u1',
      '2026-12-28:lunch',
      expect.objectContaining({ status: 'done' }),
    );

    const updated = await service.updateMealLogPortion('u1', '507f1f77bcf86cd799439061', {
      portionMultiplier: 1.5,
    });
    expect(updated.portionMultiplier).toBe(1.5);
    expect(storedLog.save).toHaveBeenCalled();

    const summary = await service.getDailySummary('u1', '2026-12-28');
    expect(summary.status).toBe('logged');

    const weekly = await service.getWeeklyMicronutrients('u1', '2026-12-28');
    expect(weekly.loggedDaysCount).toBe(1);
    expect(weekly.reliableDataPercent).toBe(100);
  });

  it('salva correção manual de código de barras e busca na base TACO', async () => {
    const { service, foodModel } = createService(false);
    const search = await service.searchFoods('u1', 'arroz');
    expect(search.attribution).toContain('TACO');
    expect(search.foods.length).toBeGreaterThan(0);

    const saved = await service.saveCustomFood('u1', {
      name: 'Iogurte grego corrigido',
      barcode: '7891000100103',
      per100g: { kcal: 90, proteinG: 10, carbsG: 6, fatG: 3, fiberG: 0 },
    });
    expect(saved.source).toBe('open_food_facts_edited');

    foodModel.findOne.mockReturnValueOnce(
      makeQueryMock({
        _id: '507f1f77bcf86cd799439051',
        name: 'Iogurte grego corrigido',
        barcode: '7891000100103',
        source: 'open_food_facts_edited',
        sourceAttribution: 'Open Food Facts (corrigido manualmente)',
        reliableMicronutrients: false,
        per100g: { kcal: 90, proteinG: 10, carbsG: 6, fatG: 3, fiberG: 0 },
        microsPer100g: {
          ironMg: 0,
          calciumMg: 120,
          potassiumMg: 150,
          vitaminCMg: 0,
          vitaminDMcg: 0,
          vitaminB12Mcg: 0.4,
          magnesiumMg: 10,
          sodiumMg: 45,
        },
        householdMeasures: [],
      }),
    );
    const lookup = await service.lookupBarcode('u1', '7891000100103');
    expect(lookup.found).toBe(true);
    expect(lookup.food?.name).toBe('Iogurte grego corrigido');
  });
});
