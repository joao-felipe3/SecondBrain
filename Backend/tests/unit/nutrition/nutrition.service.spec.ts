import { BadRequestException } from '@nestjs/common';
import { NutritionService } from '../../../src/nutrition/nutrition.service';
import type { RoutineService } from '../../../src/routine/routine.service';

function makeQuery<T>(value: T) {
  return {
    sort: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

describe('NutritionService (Fase 19 — Fatia 1)', () => {
  const routineMock = {
    inForce: jest.fn().mockResolvedValue([]),
    commitmentsBetween: jest.fn().mockResolvedValue([]),
  } as unknown as RoutineService;

  const profileModel = {
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    deleteMany: jest.fn(),
  };

  const recipeModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
    deleteMany: jest.fn(),
  };

  const planModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
    deleteMany: jest.fn(),
  };

  let service: NutritionService;

  beforeEach(() => {
    jest.clearAllMocks();
    (routineMock.inForce as jest.Mock).mockResolvedValue([]);
    (routineMock.commitmentsBetween as jest.Mock).mockResolvedValue([]);
    service = new NutritionService(
      profileModel as never,
      recipeModel as never,
      planModel as never,
      routineMock,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
    );
  });

  it('retorna perfil padrão com dados de saúde fora da IA por padrão (Item 36)', async () => {
    profileModel.findOne.mockReturnValue(makeQuery(null));

    const profile = await service.getProfile('u1');
    expect(profile.privacy.allowHealthAi).toBe(false);
    expect(profile.numberlessMode).toBe(false);
    expect(profile.defaultMealSlots).toHaveLength(4);
  });

  it('gera rascunho semanal sobre a Rotina Invisível quando a semana ainda não foi salva', async () => {
    profileModel.findOne.mockReturnValue(makeQuery(null));
    planModel.findOne.mockReturnValue(makeQuery(null));
    recipeModel.find.mockReturnValue(makeQuery([]));

    const plan = await service.getWeekPlan('u1', '2026-12-30');
    expect(plan.weekStart).toBe('2026-12-28');
    expect(plan.weekEnd).toBe('2027-01-03');
    expect(plan.persisted).toBe(false);
    expect(plan.slots).toHaveLength(28);
  });

  it('alterna para o Plano B em 1 toque e recusa se não houver Plano B cadastrado', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const planDoc = {
      _id: '64b000000000000000000001',
      weekStart: '2026-12-28',
      notes: '',
      routineSyncedAt: new Date(),
      slots: [
        {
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
          recipeId: null,
          mealTitle: 'Frango com arroz',
          servings: 1,
          planBRecipeId: null,
          planBTitle: 'Sanduíche natural',
          activeChoice: 'primary',
          status: 'planned',
          notes: '',
        },
        {
          id: '2026-12-28_dinner',
          date: '2026-12-28',
          dayOfWeek: 1,
          slotKey: 'dinner',
          label: 'Jantar',
          plannedMinute: 1200,
          location: 'home',
          availableMinutes: 40,
          canReheat: true,
          routineHint: null,
          recipeId: null,
          mealTitle: 'Sopa',
          servings: 1,
          planBRecipeId: null,
          planBTitle: '',
          activeChoice: 'primary',
          status: 'planned',
          notes: '',
        },
      ],
      save,
    };

    profileModel.findOne.mockReturnValue(makeQuery(null));
    planModel.findOne.mockReturnValue(makeQuery(planDoc));
    recipeModel.find.mockReturnValue(makeQuery([]));

    const toggled = await service.toggleSlotPlanB('u1', '2026-12-28_lunch', '2026-12-28');
    expect(save).toHaveBeenCalledTimes(1);
    expect(toggled.slots[0].activeChoice).toBe('planB');

    await expect(
      service.toggleSlotPlanB('u1', '2026-12-28_dinner', '2026-12-28'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('exporta e exclui completamente os dados de saúde do usuário (Item 36)', async () => {
    profileModel.findOne.mockReturnValue(makeQuery(null));
    recipeModel.find.mockReturnValue(makeQuery([]));
    planModel.find.mockReturnValue(makeQuery([]));

    const exported = await service.exportAllData('u1');
    expect(exported.domain).toBe('nutrition');
    expect(exported.profile.privacy.allowHealthAi).toBe(false);

    profileModel.deleteMany.mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) });
    recipeModel.deleteMany.mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 3 }) });
    planModel.deleteMany.mockReturnValue({ exec: jest.fn().mockResolvedValue({ deletedCount: 2 }) });

    const deleted = await service.deleteAllData('u1');
    expect(deleted).toEqual({
      deleted: true,
      counts: { profiles: 1, recipes: 3, mealPlans: 2 },
    });
  });
});
