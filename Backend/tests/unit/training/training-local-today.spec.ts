import type { GameLedgerService } from '../../../src/gamification/services/game-ledger.service';
import { trainingWeekFor } from '../../../src/training/training-today';
import { TrainingWorkoutService } from '../../../src/training/training-workout.service';
import { TrainingService } from '../../../src/training/training.service';

// UTC-3 (Brasil): getTimezoneOffset() = 180
const ledger = {
  getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }),
} as unknown as GameLedgerService;

const newService = () => new TrainingService({} as never, {} as never, {} as never, {} as never, ledger);

describe('Campo de Treino — "hoje" é o dia local do cliente', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['2027-01-03T23:30:00-03:00', '2026-12-28'], // domingo à noite: ainda é a semana que termina
    ['2027-01-04T00:30:00-03:00', '2027-01-04'],
  ])('sem data, em %s a semana começa em %s', async (now, monday) => {
    jest.setSystemTime(new Date(now));
    await expect(trainingWeekFor(ledger, 'u1')).resolves.toBe(monday);
  });

  it.each([
    ['2026-12-30T23:30:00-03:00', '2026-12-30'],
    ['2026-12-31T00:30:00-03:00', '2026-12-31'],
  ])('em %s o descanso e a dor sem data são registrados em %s', async (now, day) => {
    jest.setSystemTime(new Date(now));
    await expect(newService().markRestDayDone('u1')).resolves.toMatchObject({ date: day });

    const create = jest.fn(async (doc: object) => ({ toObject: () => doc }));
    const query = {
      sort: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };
    const find = jest.fn(() => query);
    const workouts = new TrainingWorkoutService(
      {} as never,
      { create, find } as never,
      { find } as never,
      {} as never,
      {} as never,
      ledger,
    );
    const { log } = await workouts.createPainLog('u1', {
      bodyArea: 'knee',
      severity: 'mild',
    } as never);
    expect(log.date).toBe(day);
  });
});
