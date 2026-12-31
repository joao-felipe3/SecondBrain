import { buildCycleMealSync, computeBodyMeasurementTrends } from '@src/nutrition/nutrition-review.rules';
import { NutritionReviewService } from '@src/nutrition/nutrition-review.service';
import type { MealPlanSlotData } from '@src/nutrition/nutrition.types';
import { DomainEvents, HealthPlanActionEvent } from '@src/shared/events';
import type { MicrocycleSessionData } from '@src/training/training.types';

function makeSlot(overrides: Partial<MealPlanSlotData> = {}): MealPlanSlotData {
  return {
    id: '2026-05-11:snack',
    date: '2026-05-11',
    dayOfWeek: 1,
    slotKey: 'snack',
    label: 'Lanche da tarde',
    plannedMinute: 16 * 60 + 30,
    location: 'work',
    availableMinutes: 15,
    canReheat: false,
    routineHint: null,
    recipeId: null,
    mealTitle: 'Banana com aveia',
    servings: 1,
    planBRecipeId: null,
    planBTitle: '',
    activeChoice: 'primary',
    status: 'planned',
    notes: '',
    ...overrides,
  };
}

function makeSession(overrides: Partial<MicrocycleSessionData> = {}): MicrocycleSessionData {
  return {
    id: 'sess-1',
    date: '2026-05-11',
    dayOfWeek: 1,
    title: 'Treino A — Superiores',
    kind: 'hypertrophy',
    plannedMinute: 18 * 60,
    durationMinutes: 60,
    intensity: 'medium',
    muscleGroups: ['chest', 'back'],
    plannedExercises: [],
    status: 'planned',
    routineHint: null,
    routineCommitmentId: null,
    recoveryWarning: null,
    notes: '',
    ...overrides,
  };
}

describe('nutrition-review.rules (Itens 30 e 35)', () => {
  it('recomenda preparo extra antes de semana pesada e identifica refeição perto do treino', () => {
    const sync = buildCycleMealSync({
      weekStart: '2026-05-11',
      nextWeekStart: '2026-05-18',
      currentWeekIntensity: 'medium',
      currentWeekIsDeload: false,
      nextWeekIntensity: 'heavy',
      nextWeekIsDeload: false,
      trainingSessions: [makeSession()],
      mealSlots: [
        makeSlot({ plannedMinute: 16 * 60 + 30, mealTitle: 'Banana com aveia' }),
        makeSlot({
          id: '2026-05-11:dinner',
          slotKey: 'dinner',
          label: 'Jantar',
          plannedMinute: 20 * 60,
          mealTitle: '',
        }),
      ],
    });

    expect(sync.prepRecommendation.level).toBe('boost');
    expect(sync.prepRecommendation.extraPortions).toBe(3);
    expect(sync.periWorkoutHints).toHaveLength(1);
    expect(sync.periWorkoutHints[0].hasPreWorkoutMeal).toBe(true);
    expect(sync.periWorkoutHints[0].hasPostWorkoutMeal).toBe(false);
    expect(sync.periWorkoutHints[0].suggestedSlotId).toBe('2026-05-11:dinner');
  });

  it('reconhece semana leve (deload) sem exigir preparo extra', () => {
    const sync = buildCycleMealSync({
      weekStart: '2026-05-11',
      nextWeekStart: '2026-05-18',
      currentWeekIntensity: 'light',
      currentWeekIsDeload: true,
      nextWeekIntensity: 'medium',
      nextWeekIsDeload: false,
      trainingSessions: [],
      mealSlots: [],
    });

    expect(sync.prepRecommendation.level).toBe('deload');
    expect(sync.prepRecommendation.extraPortions).toBe(0);
  });

  it('calcula tendências neutras por média móvel sem julgamento para medidas opcionais', () => {
    const trends = computeBodyMeasurementTrends([
      {
        date: '2026-04-01',
        weightKg: 80.2,
        waistCm: 86,
        chestCm: null,
        hipCm: null,
        armCm: null,
        thighCm: null,
      },
      {
        date: '2026-04-08',
        weightKg: 80.0,
        waistCm: 85.8,
        chestCm: null,
        hipCm: null,
        armCm: null,
        thighCm: null,
      },
      {
        date: '2026-04-15',
        weightKg: 79.4,
        waistCm: 85.6,
        chestCm: null,
        hipCm: null,
        armCm: null,
        thighCm: null,
      },
      {
        date: '2026-04-22',
        weightKg: 79.2,
        waistCm: 85.5,
        chestCm: null,
        hipCm: null,
        armCm: null,
        thighCm: null,
      },
    ]);

    const weight = trends.find((t) => t.field === 'weightKg');
    const waist = trends.find((t) => t.field === 'waistCm');
    const arm = trends.find((t) => t.field === 'armCm');

    expect(weight?.sampleCount).toBe(4);
    expect(weight?.movingAverage).toBe(79.7);
    expect(weight?.direction).toBe('down');
    expect(waist?.direction).toBe('stable');
    expect(arm?.direction).toBe('insufficient_data');
  });
});

describe('NutritionReviewService (Itens 34 e 35)', () => {
  it('salva revisão semanal de 5 min e emite HealthPlanActionEvent weekly_review', async () => {
    const savedDoc = {
      _id: 'rev-1',
      weekStart: '2026-05-11',
      blockers: ['outside_home', 'cooking'],
      whatWorked: 'Café da manhã automático',
      oneAdjustment: 'Preparar 2 lanches portáteis no domingo',
      completedAt: new Date('2026-05-17T18:00:00Z'),
    };
    const reviewModel = {
      findOneAndUpdate: jest.fn().mockReturnValue({
        lean: () => ({ exec: jest.fn().mockResolvedValue(savedDoc) }),
      }),
    };
    const publish = jest.fn();
    const svc = new NutritionReviewService(
      reviewModel as never,
      {} as never,
      {} as never,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
      undefined,
      {
        publish,
      } as never,
    );

    const view = await svc.saveWeeklyReview('user-1', '2026-05-13', {
      blockers: ['outside_home', 'cooking'],
      whatWorked: 'Café da manhã automático',
      oneAdjustment: 'Preparar 2 lanches portáteis no domingo',
    });

    expect(view.weekStart).toBe('2026-05-11');
    expect(view.oneAdjustment).toContain('lanches portáteis');
    expect(publish).toHaveBeenCalledWith(
      DomainEvents.HealthPlanAction,
      expect.any(HealthPlanActionEvent),
    );
    const ev = publish.mock.calls[0][1] as HealthPlanActionEvent;
    expect(ev.planAction.action).toBe('weekly_review');
  });

  it('rejeita medida corporal vazia e retorna lembretes desligados por padrão', async () => {
    const measurementModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({
          limit: () => ({
            lean: () => ({ exec: jest.fn().mockResolvedValue([]) }),
          }),
        }),
      }),
    };
    const nutrition = {
      getProfile: jest.fn().mockResolvedValue({
        numberlessMode: false,
        measurementRemindersEnabled: false,
      }),
    };
    const svc = new NutritionReviewService(
      {} as never,
      measurementModel as never,
      nutrition as never,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
    );

    const overview = await svc.listMeasurements('user-1');
    expect(overview.remindersEnabled).toBe(false);
    expect(overview.numberlessMode).toBe(false);
    await expect(svc.addMeasurement('user-1', { notes: 'vazio' })).rejects.toThrow(
      'Informe ao menos uma medida',
    );
  });
});
