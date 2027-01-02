/**
 * Integração da Cozinha: a resposta de quem altera um horário traz a refeição inteira, e não o documento do banco; e
 * editar uma receita só muda o que o pedido mandou.
 */
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createConnection, type Connection } from 'mongoose';
import { UpdateRecipeDto } from '@src/nutrition/nutrition.dto';
import { NutritionService } from '@src/nutrition/nutrition.service';
import { HealthProfile, HealthProfileSchema } from '@src/nutrition/schemas/health-profile.schema';
import { NutritionRecipe, NutritionRecipeSchema } from '@src/nutrition/schemas/nutrition-recipe.schema';
import { WeeklyMealPlan, WeeklyMealPlanSchema } from '@src/nutrition/schemas/weekly-meal-plan.schema';

jest.setTimeout(120_000);

const USER = 'u1';
const LUNCH = '2026-12-30_lunch';

describe('Cardápio da semana no banco', () => {
  let mongo: MongoMemoryServer;
  let conn: Connection;
  let service: NutritionService;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    conn = await createConnection(mongo.getUri('cardapio')).asPromise();
    service = new NutritionService(
      conn.model(HealthProfile.name, HealthProfileSchema) as never,
      conn.model(NutritionRecipe.name, NutritionRecipeSchema) as never,
      conn.model(WeeklyMealPlan.name, WeeklyMealPlanSchema) as never,
      {
        inForce: jest.fn().mockResolvedValue([]),
        commitmentsBetween: jest.fn().mockResolvedValue([]),
      } as never,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
    );
  });

  afterAll(async () => {
    await conn?.close();
    await mongo?.stop();
  });

  it('mudar o prato e trocar pelo Plano B devolvem o mesmo que a leitura seguinte', async () => {
    const changed = await service.updateMealSlot(USER, LUNCH, {
      mealTitle: 'Frango com arroz',
      planBTitle: 'Sanduíche natural',
    });
    expect(changed.slots).toHaveLength(28);
    expect(changed.slots.find((slot) => slot.id === LUNCH)).toMatchObject({
      label: 'Almoço',
      mealTitle: 'Frango com arroz',
      planBTitle: 'Sanduíche natural',
      activeChoice: 'primary',
    });
    // as outras refeições da semana também vêm inteiras
    expect(changed.slots.every((slot) => typeof slot.mealTitle === 'string' && slot.date)).toBe(true);
    expect(changed).toEqual(await service.getWeekPlan(USER, '2026-12-30'));

    const planB = await service.toggleSlotPlanB(USER, LUNCH);
    expect(planB.slots.find((slot) => slot.id === LUNCH)).toMatchObject({
      mealTitle: 'Frango com arroz',
      planBTitle: 'Sanduíche natural',
      activeChoice: 'planB',
    });
    expect(planB).toEqual(await service.getWeekPlan(USER, '2026-12-30'));

    const back = await service.toggleSlotPlanB(USER, LUNCH);
    expect(back.slots.find((slot) => slot.id === LUNCH)?.activeChoice).toBe('primary');
  });

  it('editar uma receita mantém o que o pedido não mandou', async () => {
    const recipe = await service.createRecipe(USER, {
      title: 'Ovos mexidos',
      description: 'Do café',
      mealTypes: ['breakfast'],
      tags: ['rápida'],
      prepMinutes: 10,
      ingredients: [{ name: 'Ovo', quantity: 2, unit: 'un', aisle: 'dairy' }],
      instructions: 'Mexa em fogo baixo.',
    });
    // como o pedido chega: uma instância do DTO, com `undefined` nos campos que faltaram
    const edited = await service.updateRecipe(
      USER,
      recipe.id,
      plainToInstance(UpdateRecipeDto, { servings: 1, estimatedCostBrl: null }),
    );
    expect(edited).toEqual({ ...recipe, servings: 1 });
  });
});
