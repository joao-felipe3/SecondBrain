import type { GameLedgerService } from '../../../src/gamification/services/game-ledger.service';
import { MarketPrepService } from '../../../src/nutrition/market-prep.service';
import { NutritionIntakeService } from '../../../src/nutrition/nutrition-intake.service';
import { NutritionReviewService } from '../../../src/nutrition/nutrition-review.service';
import { localToday, weekStartFor } from '../../../src/nutrition/nutrition-today';
import type { NutritionService } from '../../../src/nutrition/nutrition.service';

const ledgerAt = (tzOffsetMinutes: number) =>
  ({ getState: jest.fn().mockResolvedValue({ tzOffsetMinutes }) }) as unknown as GameLedgerService;

const query = <T>(value: T) => ({
  sort: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(value),
});

// UTC-3 (Brasil): getTimezoneOffset() = 180
const BRAZIL = 180;
const LATE_NIGHT = '2026-12-30T23:30:00-03:00';
const AFTER_MIDNIGHT = '2026-12-31T00:30:00-03:00';

describe('Cozinha — "hoje" é o dia local do cliente', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    [LATE_NIGHT, '2026-12-30'],
    [AFTER_MIDNIGHT, '2026-12-31'],
  ])('em %s o dia é %s', async (now, day) => {
    jest.setSystemTime(new Date(now));
    await expect(localToday(ledgerAt(BRAZIL), 'u1')).resolves.toBe(day);
  });

  it.each([
    ['2027-01-03T23:30:00-03:00', '2026-12-28'], // domingo à noite: ainda é a semana que termina
    ['2027-01-04T00:30:00-03:00', '2027-01-04'],
  ])('sem data, em %s a semana começa em %s', async (now, monday) => {
    jest.setSystemTime(new Date(now));
    await expect(weekStartFor(ledgerAt(BRAZIL), 'u1')).resolves.toBe(monday);
  });

  it('com data válida, não depende do relógio', async () => {
    jest.setSystemTime(new Date(LATE_NIGHT));
    await expect(weekStartFor(ledgerAt(BRAZIL), 'u1', '2027-01-06')).resolves.toBe('2027-01-04');
  });

  it.each([
    [LATE_NIGHT, 0, 'expiring_soon'],
    [AFTER_MIDNIGHT, -1, 'expired'],
  ])('em %s a despensa e as receitas do que vence contam %s dia(s)', async (now, daysLeft, state) => {
    jest.setSystemTime(new Date(now));
    const pantry = { _id: 'p1', name: 'Iogurte', status: 'in_stock', expiresOn: '2026-12-30' };
    const recipe = { id: 'r1', title: 'Vitamina', ingredients: [{ name: 'Iogurte' }] };
    const service = new MarketPrepService(
      { find: jest.fn(() => query([pantry])) } as never,
      {} as never,
      {} as never,
      { listRecipes: jest.fn().mockResolvedValue([recipe]) } as unknown as NutritionService,
      ledgerAt(BRAZIL),
    );

    const overview = await service.getPantryOverview('u1');
    expect(overview.items[0]).toMatchObject({ daysLeft, expiryState: state });
    expect(overview.suggestedRecipes.map((r) => r.recipeId)).toEqual(['r1']);
  });

  it.each([
    [LATE_NIGHT, '2026-12-30'],
    [AFTER_MIDNIGHT, '2026-12-31'],
  ])('em %s o registro sem data lê o dia %s', async (now, day) => {
    jest.setSystemTime(new Date(now));
    const find = jest.fn(() => query([]));
    const service = new NutritionIntakeService(
      {} as never,
      { find } as never,
      {} as never,
      {} as never,
      {} as never,
      ledgerAt(BRAZIL),
    );

    await service.listLogsForDate('u1');
    expect(find).toHaveBeenCalledWith({ userId: { $eq: 'u1' }, date: { $eq: day } });
  });

  it.each([
    [LATE_NIGHT, '2026-12-30'],
    [AFTER_MIDNIGHT, '2026-12-31'],
  ])('em %s a medida sem data é registrada em %s', async (now, day) => {
    jest.setSystemTime(new Date(now));
    const create = jest.fn(async (doc: object) => ({ toObject: () => doc }));
    const service = new NutritionReviewService(
      {} as never,
      { create } as never,
      {} as never,
      ledgerAt(BRAZIL),
    );

    await expect(service.addMeasurement('u1', { weightKg: 70 })).resolves.toMatchObject({ date: day });
  });
});
