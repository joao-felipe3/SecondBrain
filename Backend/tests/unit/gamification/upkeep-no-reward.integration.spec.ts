import { Types } from 'mongoose';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/shared/events';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
const NOW = new Date('2026-12-09T15:00:00.000Z');
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const complete = (over: Record<string, unknown> = {}) =>
  h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id: new Types.ObjectId(), name: 'Tarefa', difficult: 3, pomodorosPlanned: 2, ...over },
      undefined,
      0,
      NOW,
    ),
  );

const earned = async () => {
  const snap = await h.character.snapshot(U, { tzOffsetMinutes: 180 });
  return { xp: snap.xp, coins: snap.coins };
};

describe('Upkeep não rende XP nem moedas (Fase 9, item 5)', () => {
  it('uma Quest concluída rende XP e moedas', async () => {
    await complete({ kind: 'quest' });
    const { xp, coins } = await earned();
    expect(xp).toBeGreaterThan(0);
    expect(coins).toBeGreaterThan(0);
  });

  it('tarefa antiga, sem o campo kind, é Quest e rende', async () => {
    await complete();
    expect((await earned()).xp).toBeGreaterThan(0);
  });

  it('um Upkeep concluído não rende nada: o livro-razão só marca o dia com ação', async () => {
    await complete({ kind: 'upkeep', pillar: 'food' });
    expect(await earned()).toEqual({ xp: 0, coins: 0 });
    expect(await h.ledgerModel.countDocuments({ kind: 'task-completed' })).toBe(0);
    const [mark] = await h.ledgerModel.find({ kind: 'upkeep-completed' }).lean();
    expect(mark.deltas).toEqual({ xp: 0, coins: 0, hp: 0 });
  });
});
