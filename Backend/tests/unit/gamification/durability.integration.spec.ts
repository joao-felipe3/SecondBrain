import { Types } from 'mongoose';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { SettingsUpdatedEvent, TaskCompletedEvent } from '@src/shared/events';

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

const completeTask = (over: Record<string, unknown> = {}) =>
  h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id: new Types.ObjectId(), name: 'Missão', difficult: 4, pomodorosPlanned: 3, ...over },
      undefined,
      0,
      NOW,
    ),
  );

describe('DurabilityService & integration (Fase 9, Fatia 4)', () => {
  it('manual overwrites ($set) while upkeep keeps max ($max)', async () => {
    await h.durability.recordSignal(U, 'sleep', 85, 'manual', '2026-12-09');
    await h.durability.recordSignal(U, 'sleep', 30, 'manual', '2026-12-09');

    await h.durability.recordSignal(U, 'order', 80, 'upkeep', '2026-12-09');
    await h.durability.recordSignal(U, 'order', 40, 'upkeep', '2026-12-09');

    const rows = await h.durabilitySignalModel.find({ userId: U, day: '2026-12-09' }).lean();
    const sleep = rows.find((r) => r.pillar === 'sleep');
    const order = rows.find((r) => r.pillar === 'order');
    expect(sleep?.value).toBe(30);
    expect(order?.value).toBe(80);
  });

  it('records upkeep signal on task completion without granting XP', async () => {
    await completeTask({ kind: 'upkeep', pillar: 'food' });
    const rows = await h.durabilitySignalModel.find({ userId: U, pillar: 'food' }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0].value).toBe(80);
    expect(rows[0].source).toBe('upkeep');

    const snap = await h.character.snapshot(U, { tzOffsetMinutes: 180 }, NOW);
    expect(snap.xp).toBe(0);
    expect(snap.coins).toBe(0);
  });

  it('forgive on enabling durability ignores older bad signals (Q20)', async () => {
    for (const day of ['2026-12-06', '2026-12-07', '2026-12-08']) {
      await h.durability.recordSignal(U, 'sleep', 20, 'manual', day);
      await h.durability.recordSignal(U, 'food', 20, 'manual', day);
      await h.durability.recordSignal(U, 'order', 20, 'upkeep', day);
    }

    h.settings.durabilityEnabled = true;
    await h.listener.onSettingsUpdated(new SettingsUpdatedEvent(U, { durabilityEnabled: true }));

    const state = await h.durability.state(U, h.settings, NOW);
    expect(state.enabled).toBe(true);
    expect(state.value).toBe(70);
    expect(state.damaged).toBe(false);
  });

  it('halves XP on deep quests when damaged, respects switch off and daily bypass', async () => {
    const seedDamaged = async () => {
      for (const day of ['2026-12-07', '2026-12-08', '2026-12-09']) {
        await h.durability.recordSignal(U, 'sleep', 30, 'manual', day);
        await h.durability.recordSignal(U, 'food', 30, 'manual', day);
        await h.durability.recordSignal(U, 'order', 30, 'upkeep', day);
      }
    };
    await seedDamaged();

    // 1) Interruptor desligado: sem penalidade
    h.settings.durabilityEnabled = false;
    await completeTask({ _id: new Types.ObjectId(), kind: 'quest', difficult: 4 });
    const fullEntry = await h.ledgerModel.findOne({ kind: 'task-completed' }).lean();
    const fullXp = fullEntry!.deltas.xp!;
    const fullCoins = fullEntry!.deltas.coins!;
    expect(fullXp).toBeGreaterThan(0);

    await h.reset();
    await seedDamaged();

    // 2) Interruptor ligado e avariada: metade do XP, moedas intactas
    h.settings.durabilityEnabled = true;
    await completeTask({ _id: new Types.ObjectId(), kind: 'quest', difficult: 4 });
    const damagedEntry = await h.ledgerModel.findOne({ kind: 'task-completed' }).lean();
    expect(damagedEntry!.deltas.xp).toBe(Math.round(fullXp * 0.5));
    expect(damagedEntry!.deltas.coins).toBe(fullCoins);
    expect(damagedEntry!.modifiers).toContain('durability');

    // 3) Bypass hoje: volta a ganhar XP cheio
    await h.durability.bypassToday(U, NOW);
    const idBypass = new Types.ObjectId();
    await completeTask({ _id: idBypass, kind: 'quest', difficult: 4 });
    const bypassEntry = await h.ledgerModel
      .findOne({ idempotencyKey: `task.completed:${idBypass.toString()}` })
      .lean();
    expect(bypassEntry!.deltas.xp).toBe(fullXp);
    expect(bypassEntry!.modifiers).not.toContain('durability');
  });
});
