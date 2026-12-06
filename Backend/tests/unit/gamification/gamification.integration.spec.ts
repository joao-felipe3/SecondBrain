import { Types } from 'mongoose';
import { BadRequestException } from '@nestjs/common';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { levelForXp, xpForLevel } from '@src/gamification/rules/reward-rules.util';
import { TaskCompletedEvent } from '@src/shared/events';
import { PomodoroSessionLoggedEvent } from '@src/shared/events';

jest.setTimeout(60_000);

const U = 'ana';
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

const entry = (key: string, deltas: { xp?: number; coins?: number; hp?: number }, userId = U) => ({
  userId,
  kind: 'adjustment' as const,
  deltas,
  idempotencyKey: key,
  dayKey: '2026-12-04',
  occurredAt: new Date('2026-12-04T12:00:00Z'),
});

const task = (over: Record<string, unknown> = {}) => ({
  _id: new Types.ObjectId(),
  name: 'Tarefa',
  difficult: 3,
  priority: 2,
  pomodorosPlanned: 2,
  pomodorosDid: 2,
  ...over,
});

const completed = (t: Record<string, unknown>, at = '2026-12-04T15:00:00Z') =>
  new TaskCompletedEvent(t, undefined, 0, new Date(at));

const session = (over: Record<string, unknown> = {}) =>
  new PomodoroSessionLoggedEvent(U, {
    id: new Types.ObjectId().toString(),
    taskId: 't1',
    kind: 'focus',
    plannedSeconds: 1500,
    actualSeconds: 1500,
    completed: true,
    startedAt: new Date('2026-12-04T12:00:00Z'),
    endedAt: new Date('2026-12-04T12:25:00Z'),
    ...over,
  } as any);

describe('GameLedgerService', () => {
  it('should record an entry once per idempotency key', async () => {
    expect(await h.ledger.record(entry('k1', { xp: 10, coins: 2 }))).not.toBeNull();
    expect(await h.ledger.record(entry('k1', { xp: 10, coins: 2 }))).toBeNull();
    expect(await h.ledgerModel.countDocuments()).toBe(1);
    const state = await h.ledger.getState(U);
    expect(state.toObject()).toMatchObject({ xp: 10, coins: 2, hp: 100, entries: 1 });
  });

  it('should not duplicate when the same event arrives concurrently', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => h.ledger.record(entry('same', { xp: 7 }))),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await h.ledger.getState(U)).xp).toBe(7);
  });

  it('should apply concurrent entries of the same user without losing any', async () => {
    await Promise.all(Array.from({ length: 10 }, (_, i) => h.ledger.record(entry(`c${i}`, { xp: 3 }))));
    expect((await h.ledger.getState(U)).xp).toBe(30);
  });

  it('should rebuild to the same totals as the incremental projection', async () => {
    await h.ledger.record(entry('a', { xp: 40, coins: 8 }));
    await h.ledger.record(entry('b', { hp: -60 }));
    await h.ledger.record(entry('c', { hp: -60 }));
    await h.ledger.record(entry('d', { coins: -3, hp: 15 }));
    const incremental = (await h.ledger.getState(U)).toObject();

    await h.stateModel.updateOne({ userId: U }, { $set: { xp: 0, coins: 0, hp: 100, entries: 0 } });
    const rebuilt = await h.ledger.rebuild(U);
    expect(rebuilt).toEqual({
      xp: incremental.xp,
      coins: incremental.coins,
      hp: incremental.hp,
      maxHp: 100,
      entries: 4,
    });
    expect(rebuilt.hp).toBe(16); // 100 → 40 → 1 (piso) → 16
  });

  it('should rebuild only from the user own entries', async () => {
    await h.ledger.record(entry('mine', { xp: 5 }, 'ana'));
    await h.ledger.record(entry('theirs', { xp: 900 }, 'bia'));
    expect((await h.ledger.rebuild('ana')).xp).toBe(5);
  });

  it('should keep users apart', async () => {
    await h.ledger.record(entry('x', { xp: 5 }, 'ana'));
    await h.ledger.record(entry('y', { xp: 9 }, 'bia'));
    expect((await h.ledger.getState('ana')).xp).toBe(5);
    expect((await h.ledger.getState('bia')).xp).toBe(9);
    expect(await h.ledger.count('ana', {})).toBe(1);
  });

  it('should announce every reward and only real level ups', async () => {
    await h.ledger.record(entry('r1', { xp: 10 }));
    expect(h.emitter.emit.mock.calls.map((c) => c[0])).toEqual(['game.reward_granted']);
    h.emitter.emit.mockClear();

    await h.ledger.record(entry('r2', { xp: xpForLevel(3) }));
    const names = h.emitter.emit.mock.calls.map((c) => c[0]);
    expect(names).toEqual(['game.reward_granted', 'game.level_up']);
    const levelUp = h.emitter.emit.mock.calls[1][1];
    expect(levelUp).toMatchObject({ userId: U, fromLevel: 1, toLevel: levelForXp(10 + xpForLevel(3)) });
  });

  it('should list the most recent entries first', async () => {
    await h.ledger.record(entry('old', { xp: 1 }));
    await h.ledger.record(entry('new', { xp: 2 }));
    const recent = await h.ledger.recent(U, 1);
    expect(recent.map((e) => e.idempotencyKey)).toEqual(['new']);
  });
});

describe('GameEventsListener', () => {
  it('should give XP and coins for a completed task to the default user', async () => {
    await h.listener.onTaskCompleted(completed(task()));
    const state = await h.ledger.getState(DEFAULT_GAME_USER_ID);
    expect(state.xp).toBeGreaterThan(0);
    expect(state.coins).toBeGreaterThan(0);
    const [saved] = await h.ledgerModel.find().lean();
    expect(saved).toMatchObject({
      kind: 'task-completed',
      source: { event: 'task.completed' },
      dayKey: '2026-12-04',
      rulesVersion: expect.any(Number),
    });
    expect(saved.explanation).toContain('Tarefa concluída');
  });

  it('should not pay the same task twice', async () => {
    const t = task();
    await h.listener.onTaskCompleted(completed(t));
    await h.listener.onTaskCompleted(completed(t));
    expect(await h.ledgerModel.countDocuments({ kind: 'task-completed' })).toBe(1);
  });

  it('should give nothing while paused or disabled, and resume after', async () => {
    h.settings.gamificationPaused = true;
    await h.listener.onTaskCompleted(completed(task()));
    await h.listener.onSessionLogged(session());
    h.settings.gamificationPaused = false;
    h.settings.gamificationEnabled = false;
    await h.listener.onTaskCompleted(completed(task()));
    expect(await h.ledgerModel.countDocuments({ kind: 'task-completed' })).toBe(0);

    h.settings.gamificationEnabled = true;
    await h.listener.onTaskCompleted(completed(task()));
    expect(await h.ledgerModel.countDocuments({ kind: 'task-completed' })).toBe(1);
  });

  it('should pay less for a burst of trivial tasks on the same local day', async () => {
    const trivial = () => task({ difficult: 0, priority: 1, pomodorosPlanned: 1, pomodorosDid: 0 });
    for (let i = 0; i < 6; i += 1) await h.listener.onTaskCompleted(completed(trivial()));
    const entries = await h.ledgerModel.find().sort({ createdAt: 1, _id: 1 }).lean();
    const xps = entries.map((e) => e.deltas.xp);
    expect(xps[5]).toBeLessThan(xps[0]);
    expect(entries.every((e) => e.meta.trivial === true)).toBe(true);
  });

  it('should start a new day with full pay for trivials', async () => {
    const trivial = () => task({ difficult: 0, priority: 1, pomodorosPlanned: 1, pomodorosDid: 0 });
    for (let i = 0; i < 6; i += 1) {
      await h.listener.onTaskCompleted(completed(trivial(), '2026-12-03T15:00:00Z'));
    }
    await h.listener.onTaskCompleted(completed(trivial(), '2026-12-04T15:00:00Z'));
    const entries = await h.ledgerModel.find().sort({ createdAt: 1, _id: 1 }).lean();
    expect(entries[6].deltas.xp).toBe(entries[0].deltas.xp);
  });

  it('should count trivials per local day using the stored client offset', async () => {
    await h.character.snapshot(DEFAULT_GAME_USER_ID, { tzOffsetMinutes: 180 });
    await h.listener.onTaskCompleted(completed(task(), '2026-12-05T01:30:00Z'));
    const [saved] = await h.ledgerModel.find().lean();
    expect(saved.dayKey).toBe('2026-12-04');
  });

  it('should ignore events without a task id and never throw', async () => {
    await expect(h.listener.onTaskCompleted({} as any)).resolves.toBeUndefined();
    await expect(h.listener.onSessionLogged({} as any)).resolves.toBeUndefined();
    expect(await h.ledgerModel.countDocuments()).toBe(0);
  });

  it('should give focus XP for a pomodoro, once, and nothing for breaks', async () => {
    const s = session();
    await h.listener.onSessionLogged(s);
    await h.listener.onSessionLogged(s);
    await h.listener.onSessionLogged(session({ kind: 'short-break', taskId: null }));
    const entries = await h.ledgerModel.find().lean();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ userId: U, kind: 'focus-session' });
    expect(entries[0].deltas.xp).toBeGreaterThan(0);
  });

  it('should treat a task that belongs to a milestone or wave as a key task', async () => {
    await h.listener.onTaskCompleted(completed(task({ _id: new Types.ObjectId() })));
    await h.listener.onTaskCompleted(completed(task({ waveId: 'w1' })));
    const [plain, key] = await h.ledgerModel
      .find({ kind: 'task-completed' })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    expect(key.deltas.xp).toBeGreaterThan(plain.deltas.xp);
    expect(key.explanation).toContain('Tarefa-chave do projeto');
  });
});

describe('CharacterService.snapshot', () => {
  it('should remember the client offset and report the game status', async () => {
    h.settings.gamificationPaused = true;
    const snap = await h.character.snapshot(U, { tzOffsetMinutes: 180 });
    expect(snap.status).toBe('paused');
    expect((await h.ledger.getState(U)).tzOffsetMinutes).toBe(180);
    expect(await h.character.tzOf(U)).toBe(180);
  });

  it('should keep the stored offset when the client sends none', async () => {
    await h.character.snapshot(U, { tzOffsetMinutes: 120 });
    await h.character.snapshot(U);
    expect(await h.character.tzOf(U)).toBe(120);
  });
});

describe('GameBackfillService', () => {
  const save = (over: Record<string, unknown> = {}) =>
    h.taskModel.create({
      name: 'Antiga',
      pomodorosPlanned: 1,
      isConcluded: true,
      status: 'done',
      difficult: 2,
      statusUpdatedAt: new Date('2026-11-20T15:00:00Z'),
      ...over,
    });

  it('should pay the tasks completed before the game, once, skipping skipped habits and open tasks', async () => {
    await save();
    await save({ difficult: 4 });
    await save({ recurringState: 'skipped' });
    await save({ isConcluded: false, status: 'todo' });

    expect(await h.backfill.backfillCompletedTasks(DEFAULT_GAME_USER_ID)).toEqual({
      found: 2,
      created: 2,
    });
    expect(await h.backfill.backfillCompletedTasks(DEFAULT_GAME_USER_ID)).toEqual({
      found: 2,
      created: 0,
    });
    const entries = await h.ledgerModel.find().lean();
    expect(entries.every((e) => e.meta.backfill === true && e.dayKey === '2026-11-20')).toBe(true);
  });

  it('should share the live key, so a task paid live is not paid again', async () => {
    const t = await save();
    await h.listener.onTaskCompleted(completed(t.toObject() as unknown as Record<string, unknown>));
    expect(await h.backfill.backfillCompletedTasks(DEFAULT_GAME_USER_ID)).toEqual({
      found: 1,
      created: 0,
    });
  });

  it('should not apply the trivial decay to old tasks', async () => {
    for (let i = 0; i < 6; i += 1) await save({ difficult: 0 });
    await h.backfill.backfillCompletedTasks(DEFAULT_GAME_USER_ID);
    const xps = (await h.ledgerModel.find().lean()).map((e) => e.deltas.xp);
    expect(new Set(xps).size).toBe(1);
  });

  it('should refuse while the game is paused', async () => {
    h.settings.gamificationPaused = true;
    await expect(h.backfill.backfillCompletedTasks(DEFAULT_GAME_USER_ID)).rejects.toThrow(
      BadRequestException,
    );
  });
});
