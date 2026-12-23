import 'reflect-metadata';
import { Types } from 'mongoose';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/shared/events';
import { PomodoroSessionLoggedEvent } from '@src/shared/events';
import { CreateRewardDto } from '@src/gamification/dto/reward.dto';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
const NOW = new Date('2026-12-09T15:00:00.000Z'); // quarta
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

const giveCoins = (coins: number, key = `gift:${coins}:${Math.random()}`) =>
  h.ledger.record({
    userId: U,
    kind: 'adjustment',
    deltas: { coins },
    idempotencyKey: key,
    dayKey: '2026-12-09',
    occurredAt: NOW,
  });

const complete = (over: Record<string, unknown> = {}, at = NOW) =>
  h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id: new Types.ObjectId(), difficult: 2, pomodorosPlanned: 1, ...over },
      undefined,
      0,
      at,
    ),
  );

describe('rewards CRUD (item 6)', () => {
  it('should create, list, edit and delete rewards of the user only', async () => {
    const coffee = await h.rewards.create(U, { name: '  Café especial ', price: 30, weeklyLimit: 2 });
    expect(coffee).toMatchObject({ name: 'Café especial', price: 30, weeklyLimit: 2, active: true });
    await h.rewards.create('bia', { name: 'Da Bia', price: 5 });

    expect((await h.rewards.list(U, NOW)).map((r) => r.name)).toEqual(['Café especial']);
    const edited = await h.rewards.update(U, coffee.id, { price: 25, active: false });
    expect(edited).toMatchObject({ price: 25, active: false });
    await expect(h.rewards.update('bia', coffee.id, { price: 1 })).rejects.toThrow(NotFoundException);
    await expect(h.rewards.update(U, 'not-an-id', { price: 1 })).rejects.toThrow(NotFoundException);

    await h.rewards.remove(U, coffee.id);
    expect(await h.rewards.list(U, NOW)).toEqual([]);
  });

  it('should refuse a blank name, on create and on edit', async () => {
    await expect(h.rewards.create(U, { name: '   ', price: 3 })).rejects.toThrow(BadRequestException);
    const r = await h.rewards.create(U, { name: 'X', price: 3 });
    await expect(h.rewards.update(U, r.id, { name: ' ' })).rejects.toThrow(BadRequestException);
  });

  it('should validate the body', async () => {
    const errorsOf = async (plain: object) =>
      (await validate(plainToInstance(CreateRewardDto, plain))).map((e) => e.property).sort();
    expect(await errorsOf({ name: 'Série', price: 50, weeklyLimit: 3 })).toEqual([]);
    expect(await errorsOf({ name: '', price: 0, weeklyLimit: 99 })).toEqual([
      'name',
      'price',
      'weeklyLimit',
    ]);
  });
});

describe('shop (item 7)', () => {
  it('should explain how many coins are missing', async () => {
    const r = await h.rewards.create(U, { name: 'Série', price: 50 });
    await giveCoins(45);
    await expect(h.rewards.redeem(U, r.id, NOW)).rejects.toThrow(
      'Faltam 5 moedas para esta recompensa.',
    );
    await giveCoins(4);
    await expect(h.rewards.redeem(U, r.id, NOW)).rejects.toThrow('Falta 1 moeda para esta recompensa.');
  });

  it('should take the price from the coins and keep the purchase in the ledger', async () => {
    const r = await h.rewards.create(U, { name: 'Série', price: 50 });
    await giveCoins(80);
    const result = await h.rewards.redeem(U, r.id, NOW);
    expect(result.coins).toBe(30);
    expect(result.reward.boughtThisWeek).toBe(1);
    const [entry] = await h.ledgerModel.find({ kind: 'reward-redeemed' }).lean();
    expect(entry.deltas.coins).toBe(-50);
    expect(entry.meta).toMatchObject({ rewardId: r.id, name: 'Série', price: 50 });

    // apagar a recompensa não apaga a compra
    await h.rewards.remove(U, r.id);
    expect(await h.ledgerModel.countDocuments({ kind: 'reward-redeemed' })).toBe(1);
  });

  it('should report the weekly limit before the missing coins', async () => {
    const r = await h.rewards.create(U, { name: 'Doce', price: 10, weeklyLimit: 1 });
    await giveCoins(12);
    await h.rewards.redeem(U, r.id, NOW);
    await expect(h.rewards.redeem(U, r.id, NOW)).rejects.toThrow('Limite da semana atingido (1).');
  });

  it('should buy with exactly the price in coins', async () => {
    const r = await h.rewards.create(U, { name: 'Série', price: 50 });
    await giveCoins(50);
    expect((await h.rewards.redeem(U, r.id, NOW)).coins).toBe(0);
  });

  it('should respect the weekly limit and reset it on Monday', async () => {
    const r = await h.rewards.create(U, { name: 'Doce', price: 1, weeklyLimit: 2 });
    await giveCoins(10);
    await h.rewards.redeem(U, r.id, NOW);
    await h.rewards.redeem(U, r.id, new Date('2026-12-09T16:00:00Z'));
    await expect(h.rewards.redeem(U, r.id, new Date('2026-12-13T10:00:00Z'))).rejects.toThrow(
      'Limite da semana atingido (2).',
    );
    const monday = await h.rewards.redeem(U, r.id, new Date('2026-12-14T10:00:00Z'));
    expect(monday.reward.boughtThisWeek).toBe(1);
  });

  it('should never spend more than the balance, even with simultaneous purchases', async () => {
    const r = await h.rewards.create(U, { name: 'Doce', price: 10 });
    await giveCoins(25);
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) => h.rewards.redeem(U, r.id, new Date(NOW.getTime() + i))),
    );
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(2);
    expect((await h.ledger.getState(U)).coins).toBe(5);
  });

  it('should refuse an inactive reward and a disabled game, but allow buying while paused', async () => {
    const r = await h.rewards.create(U, { name: 'Doce', price: 1, active: false });
    await giveCoins(5);
    await expect(h.rewards.redeem(U, r.id, NOW)).rejects.toThrow('Esta recompensa está desativada.');
    await h.rewards.update(U, r.id, { active: true });
    h.settings.gamificationEnabled = false;
    await expect(h.rewards.redeem(U, r.id, NOW)).rejects.toThrow('A gamificação está desligada.');
    h.settings.gamificationEnabled = true;
    h.settings.gamificationPaused = true;
    expect((await h.rewards.redeem(U, r.id, NOW)).coins).toBe(4);
  });
});

describe('variable reward, deep focus and noise in the real flow', () => {
  it('should apply the surprise bonus only with a tier on, and say so in the snapshot', async () => {
    const off = await h.character.snapshot(U, {}, NOW);
    expect(off.variableRewards).toBeNull();

    h.settings.variableRewardsTier = 'high';
    const on = await h.character.snapshot(U, {}, NOW);
    expect(on.variableRewards).toMatchObject({ tier: 'high', label: 'alta' });
    expect(on.modifiers).toContain('variable-reward:high');

    for (let i = 0; i < 40; i += 1) await complete();
    const bonus = await h.ledgerModel.find({ modifiers: 'variable-reward:high' }).lean();
    expect(bonus.length).toBeGreaterThan(0);
    expect(bonus.length).toBeLessThan(40);
    expect(bonus[0].explanation.at(-1)).toMatch(/^Bônus surpresa \(faixa alta\): \+\d+ XP$/);
  });

  it('should keep the same totals after a rebuild, bonuses included', async () => {
    h.settings.variableRewardsTier = 'high';
    for (let i = 0; i < 20; i += 1) await complete({ pomodorosDid: i % 5 });
    const before = (await h.ledger.getState(U)).toObject();
    const rebuilt = await h.ledger.rebuild(U);
    expect(rebuilt.xp).toBe(before.xp);
    expect(rebuilt.coins).toBe(before.coins);
  });

  it('should pay a deep task and a long focus more', async () => {
    await complete({ pomodorosDid: 2 });
    await complete({ pomodorosDid: 3 });
    const [normal, deep] = await h.ledgerModel.find().sort({ createdAt: 1, _id: 1 }).lean();
    expect(deep.modifiers).toContain('deep-focus');
    expect(normal.modifiers).not.toContain('deep-focus');
    expect(deep.explanation).toContain('Foco profundo: +50%');

    await h.listener.onSessionLogged(
      new PomodoroSessionLoggedEvent(U, {
        id: 'long',
        taskId: 't',
        kind: 'focus',
        plannedSeconds: 3000,
        actualSeconds: 3000,
        completed: true,
        startedAt: NOW,
        endedAt: NOW,
      }),
    );
    const [focus] = await h.ledgerModel.find({ kind: 'focus-session' }).lean();
    expect(focus.modifiers).toEqual(['deep-focus']);
  });

  it('should not boost with the deep focus bonus at 0%', async () => {
    h.settings.deepFocusBonus = 0;
    await complete({ pomodorosDid: 5 });
    const [entry] = await h.ledgerModel.find().lean();
    expect(entry.modifiers).toEqual(['class-adventurer']);
  });

  it('should keep the last gain in the snapshot for the client to celebrate', async () => {
    await complete();
    const snap = await h.character.snapshot(U, {}, NOW);
    expect(snap.lastReward).toMatchObject({
      kind: 'task-completed',
      deltas: { xp: expect.any(Number) },
    });
  });

  it('should warn about noise only when opted in, suggesting one deep open task', async () => {
    const trivial = { difficult: 0, priority: 1, pomodorosPlanned: 1, pomodorosDid: 0 };
    for (let i = 0; i < 5; i += 1) await complete(trivial);
    expect((await h.character.snapshot(U, {}, NOW)).noise).toBeNull();

    h.settings.noiseWarnings = true;
    const deep = await h.taskModel.create({
      name: 'Escrever o capítulo',
      pomodorosPlanned: 4,
      difficult: 4,
    });
    await h.taskModel.create({
      name: 'Molde',
      pomodorosPlanned: 4,
      difficult: 5,
      priority: 4,
      recurringRule: { frequency: 'daily', interval: 1 },
      isRecurringInstance: false,
    });
    const snap = await h.character.snapshot(U, {}, NOW);
    expect(snap.noise).toEqual({
      trivialsToday: 5,
      warning: true,
      suggestion: { id: String(deep._id), name: 'Escrever o capítulo' },
    });
  });

  it('should not warn below the threshold', async () => {
    h.settings.noiseWarnings = true;
    await complete({ difficult: 0, pomodorosPlanned: 1, pomodorosDid: 0 });
    expect((await h.character.snapshot(U, {}, NOW)).noise).toEqual({
      trivialsToday: 1,
      warning: false,
      suggestion: null,
    });
  });
});

describe('butim da missão difícil', () => {
  it('should grant one drop for a hard task, once, and show it in the snapshot', async () => {
    const task = { _id: new Types.ObjectId(), difficult: 4, pomodorosPlanned: 1 };
    const event = () => new TaskCompletedEvent(task, undefined, 0, NOW);
    await h.listener.onTaskCompleted(event());
    await h.listener.onTaskCompleted(event());

    const snapshot = await h.character.snapshot(U, {}, NOW);
    const drops = snapshot.lootDrops as Array<{ id: string; rarity: string }>;
    expect(drops).toHaveLength(1);
    expect(drops[0].id).toBe(`loot.drop:${String(task._id)}`);
    expect(['raro', 'epico', 'lendario']).toContain(drops[0].rarity);
    expect(await h.ledgerModel.countDocuments({ kind: 'bonus', 'meta.loot': { $exists: true } })).toBe(
      1,
    );
  });

  it('should drop for a risk mitigation action, even an easy one, and say it was prevention', async () => {
    const task = { _id: new Types.ObjectId(), pomodorosPlanned: 1, prevention: true };
    await h.listener.onTaskCompleted(new TaskCompletedEvent(task, undefined, 0, NOW));

    const snapshot = await h.character.snapshot(U, {}, NOW);
    const drops = snapshot.lootDrops as Array<{ rarity: string; prevention: boolean }>;
    expect(drops).toHaveLength(1);
    expect(drops[0].prevention).toBe(true);
    expect(drops[0].rarity).not.toBe('comum');
  });

  it('should not drop for an easy task, nor when the game is off', async () => {
    await complete({ difficult: 2 });
    expect(await h.ledgerModel.countDocuments({ kind: 'bonus' })).toBe(0);

    h.settings.gamificationEnabled = false;
    await complete({ difficult: 5 });
    expect(await h.ledgerModel.countDocuments({ kind: 'bonus' })).toBe(0);
  });

  it('should keep the task reward but skip the drop while the loot switch is off', async () => {
    const task = { _id: new Types.ObjectId(), difficult: 5 };
    const event = () => new TaskCompletedEvent(task, undefined, 0, NOW);
    h.settings.lootDropsEnabled = false;
    await h.listener.onTaskCompleted(event());
    const paid = await h.ledgerModel.findOne({ kind: 'task-completed' }).lean();
    expect(paid?.deltas.xp).toBeGreaterThan(0);
    expect(await h.ledgerModel.countDocuments({ kind: 'bonus' })).toBe(0);

    // ligar de novo não paga o que passou, só as próximas missões
    h.settings.lootDropsEnabled = true;
    await h.listener.onTaskCompleted(event());
    expect(await h.ledgerModel.countDocuments({ kind: 'bonus' })).toBe(0);
    await complete({ difficult: 5 });
    expect(await h.ledgerModel.countDocuments({ kind: 'bonus' })).toBe(1);
  });

  it('should pay the prize in XP or items, never in coins, and never repeat an owned item', async () => {
    for (let i = 0; i < 12; i += 1) await complete({ difficult: 5 });
    const snapshot = await h.character.snapshot(U, {}, NOW);
    const items = snapshot.lootItems as string[];
    expect(new Set(items).size).toBe(items.length);
    const prizes = await h.ledgerModel.find({ kind: 'bonus', 'meta.loot': { $exists: true } }).lean();
    expect(prizes).toHaveLength(12);
    expect(prizes.every((p) => p.deltas.coins === 0)).toBe(true);
    expect(prizes.reduce((sum, p) => sum + p.deltas.xp, 0)).toBeGreaterThan(0);
  });
});

describe('coleção de butins', () => {
  it('should list every drop, newest first, with what fell and where it came from', async () => {
    for (let i = 0; i < 3; i += 1) await complete({ difficult: 4, name: `Missão ${i}` });
    const drops = await h.ledger.lootDrops(U, 200);
    expect(drops).toHaveLength(3);
    expect(drops.map((d) => d.taskName)).toEqual(['Missão 2', 'Missão 1', 'Missão 0']);
    for (const drop of drops) {
      expect(drop.id).toMatch(/^loot\.drop:/);
      expect(['item', 'xp']).toContain(drop.kind);
    }
  });
});
