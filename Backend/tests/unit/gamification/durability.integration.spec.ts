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

  it('o sono medido entra como `health`, só o de hoje, e a resposta da pessoa vence', async () => {
    const ended = new Date('2026-12-09T09:00:00.000Z');
    expect(await h.durability.recordMeasuredSleep(U, 430, ended, NOW)).toEqual({ recorded: true });
    expect(await h.durability.sleepOn(U, '2026-12-09')).toBe('good');

    await h.durability.recordSignal(U, 'sleep', 30, 'manual', '2026-12-09');
    expect(await h.durability.sleepOn(U, '2026-12-09')).toBe('bad');

    const old = new Date('2026-12-06T09:00:00.000Z');
    expect(await h.durability.recordMeasuredSleep(U, 430, old, NOW)).toEqual({ recorded: false });
    expect(await h.durability.sleepOn(U, '2026-12-06')).toBeNull();
  });

  it('apagar o sono medido não mexe no que a pessoa respondeu', async () => {
    const ended = new Date('2026-12-09T09:00:00.000Z');
    await h.durability.recordMeasuredSleep(U, 430, ended, NOW);
    await h.durability.recordSignal(U, 'sleep', 30, 'manual', '2026-12-08');
    expect(await h.durability.measuredNights(U)).toEqual({ nights: 1 });

    expect(await h.durability.dropMeasuredSleep(U)).toEqual({ removed: 1 });
    expect(await h.durability.measuredNights(U)).toEqual({ nights: 0 });
    expect(await h.durability.sleepOn(U, '2026-12-09')).toBeNull();
    expect(await h.durability.sleepOn(U, '2026-12-08')).toBe('bad');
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
    const fullXp = fullEntry!.deltas.xp;
    const fullCoins = fullEntry!.deltas.coins;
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

describe('Ordem sem Upkeep e sugestões da dívida', () => {
  const at = (day: string) => new Date(`${day}T15:00:00.000Z`);
  const orderOn = async (day: string) =>
    (await h.durability.state(U, h.settings, at(day))).pillars.order;
  const live = async (from: number, to: number, each?: (day: string) => Promise<unknown>) => {
    for (let d = from; d <= to; d += 1) {
      const day = `2026-12-${String(d).padStart(2, '0')}`;
      await each?.(day);
      await h.durability.state(U, h.settings, at(day));
    }
  };

  beforeEach(() => {
    h.settings.durabilityEnabled = true;
  });

  it('começa a contar no dia seguinte ao que ligou, sem cobrar o passado nem o dia de hoje', async () => {
    expect(await orderOn('2026-12-02')).toMatchObject({ value: 70, daysWithData: 0 });
    expect(await orderOn('2026-12-03')).toMatchObject({ daysWithData: 0 });
    expect(await orderOn('2026-12-05')).toMatchObject({ value: 70, daysWithData: 2 });
    expect(await orderOn('2026-12-06')).toMatchObject({ value: 30, daysWithData: 3 });
  });

  it('um Upkeep por dia segura a Ordem; parar faz cair aos poucos', async () => {
    await live(2, 6, (day) => h.durability.recordSignal(U, 'order', 80, 'upkeep', day));
    expect((await orderOn('2026-12-07')).value).toBe(80);
    expect((await orderOn('2026-12-08')).value).toBe(72);
    expect((await orderOn('2026-12-09')).value).toBe(63);
  });

  it('ausência marcada e app fechado por dias não derrubam a Ordem', async () => {
    await live(2, 4, (day) => h.durability.recordSignal(U, 'order', 80, 'upkeep', day));
    await h.absences.add(U, { from: '2026-12-05', to: '2026-12-07' }, 'away');
    expect((await orderOn('2026-12-08')).value).toBe(80);
    await h.absenceModel.deleteMany({});
    await h.ledger.setExtra(U, { lastVisitDay: '2026-12-04' });
    expect((await orderOn('2026-12-08')).value).toBe(80);
  });

  it('a pausa zera a contagem: voltar não cobra os dias parados', async () => {
    await live(2, 4);
    h.settings.gamificationPaused = true;
    await live(5, 8);
    h.settings.gamificationPaused = false;
    expect(await orderOn('2026-12-09')).toMatchObject({ value: 70, daysWithData: 0 });
  });

  it('desligada, nada cai', async () => {
    h.settings.durabilityEnabled = false;
    await live(2, 9);
    expect(await orderOn('2026-12-10')).toMatchObject({ value: 70, daysWithData: 0 });
  });

  it('dias ruins de sono e comida, sem Upkeep, chegam à avaria e à dívida; cuidar da base tira dela', async () => {
    const bad = async (day: string) => {
      await h.durability.recordSignal(U, 'sleep', 30, 'manual', day);
      await h.durability.recordSignal(U, 'food', 30, 'manual', day);
    };
    await live(1, 8, bad);
    const state = await h.durability.state(U, h.settings, at('2026-12-08'));
    expect(state).toMatchObject({ value: 30, damaged: true });
    expect(state.debt).not.toBeNull();
    const { trend } = await h.durability.history(U, ['2026-12-08'], at('2026-12-08'));
    expect(trend).toEqual([{ day: '2026-12-08', value: 30 }]);

    await live(9, 12, async (day) => {
      await bad(day);
      await h.durability.recordSignal(U, 'order', 80, 'upkeep', day);
    });
    const better = await h.durability.state(U, h.settings, at('2026-12-12'));
    expect(better).toMatchObject({ damaged: false, debt: null });
  });

  it('com muitas Quests abertas, a dívida ainda sugere os Upkeeps de verdade', async () => {
    const task = (over: Record<string, unknown>) => ({
      name: 'Quest',
      priority: 9,
      pomodorosPlanned: 1,
      status: 'todo',
      isConcluded: false,
      ...over,
    });
    await h.taskModel.insertMany([
      ...Array.from({ length: 40 }, () => task({})),
      task({ name: 'Trocar a roupa de cama', kind: 'upkeep', pillar: 'sleep', priority: 1 }),
      task({ name: 'Guardada', kind: 'upkeep', pillar: 'food', priority: 1, shelf: 'parked' }),
    ]);
    await live(1, 8, async (day) => {
      await h.durability.recordSignal(U, 'sleep', 30, 'manual', day);
      await h.durability.recordSignal(U, 'food', 30, 'manual', day);
    });
    const { debt } = await h.durability.state(U, h.settings, at('2026-12-08'));
    expect(debt!.suggestions.map((s) => s.title)).toContain('Trocar a roupa de cama');
    expect(debt!.suggestions.map((s) => s.title)).not.toContain('Guardada');
  });
});
