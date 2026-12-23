import { Types } from 'mongoose';
import { BadRequestException, HttpException } from '@nestjs/common';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/shared/events';
import { SettingsUpdatedEvent } from '@src/shared/events';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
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

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00.000Z`);
const snap = (day: string, hour = 12) => h.character.snapshot(U, {}, at(day, hour));
const hpEntries = () => h.ledgerModel.find({ kind: 'hp-change' }).sort({ dayKey: 1 }).lean();
const complete = (day: string, over: Record<string, unknown> = {}) =>
  h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id: new Types.ObjectId(), difficult: 2, pomodorosPlanned: 1, ...over },
      undefined,
      0,
      at(day, 15),
    ),
  );

describe('check-in (item 2)', () => {
  it('should store the mood, show it in the snapshot and give no XP', async () => {
    const result = await h.character.checkIn(U, 'productive', at('2026-12-04', 10));
    expect(result.mood).toMatchObject({ value: 'productive', label: 'Produtivo', today: true });
    // o check-in em si não rende (uma missão "marcar o check-in" pode render, à parte)
    const missionXp = (await h.ledgerModel.find({ kind: 'mission' }).lean()).reduce(
      (sum, e) => sum + e.deltas.xp,
      0,
    );
    expect(result.xp).toBe(missionXp);
    const [entry] = await h.ledgerModel.find({ kind: 'check-in' }).lean();
    expect(entry.deltas).toEqual({ xp: 0, coins: 0, hp: 0 });
    expect(entry.meta).toMatchObject({ mood: 'productive' });
    const names = h.emitter.emit.mock.calls.map((c) => c[0]);
    expect(names).toContain('character.checked_in');
    const rewardKinds = h.emitter.emit.mock.calls
      .filter((c) => c[0] === 'game.reward_granted')
      .map((c) => c[1].kind);
    expect(rewardKinds).not.toContain('check-in');
  });

  it('should allow only one check-in per hour', async () => {
    await h.character.checkIn(U, 'neutral', at('2026-12-04', 10));
    const again = h.character.checkIn(U, 'distracted', new Date('2026-12-04T10:30:00Z'));
    await expect(again).rejects.toThrow(HttpException);
    await expect(again).rejects.toThrow(/30 min/);
    const later = await h.character.checkIn(U, 'distracted', new Date('2026-12-04T11:00:00Z'));
    expect(later.mood).toMatchObject({ value: 'distracted' });
  });

  it('should keep the time of an answer given without internet, and never replace a newer one', async () => {
    const now = at('2026-12-04', 18);
    const late = await h.character.checkIn(U, 'neutral', now, '2026-12-04T09:00:00.000Z');
    expect(late.mood).toMatchObject({ value: 'neutral', at: '2026-12-04T09:00:00.000Z' });

    // o mesmo envio de novo não vira 429 nem um segundo lançamento
    await h.character.checkIn(U, 'neutral', now, '2026-12-04T09:00:00.000Z');
    expect(await h.ledgerModel.countDocuments({ kind: 'check-in' })).toBe(1);

    const older = await h.character.checkIn(U, 'distracted', now, '2026-12-03T09:00:00.000Z');
    expect(older.mood).toMatchObject({ value: 'neutral' });
    const days = await h.ledgerModel.distinct('dayKey', { kind: 'check-in' });
    expect(days.sort()).toEqual(['2026-12-03', '2026-12-04']);
  });

  it('should refuse a late answer older than a week and treat a clock ahead as now', async () => {
    const now = at('2026-12-20', 10);
    await expect(h.character.checkIn(U, 'neutral', now, '2026-12-01T10:00:00.000Z')).rejects.toThrow(
      BadRequestException,
    );
    const ahead = await h.character.checkIn(U, 'neutral', now, '2027-01-01T10:00:00.000Z');
    expect(ahead.mood).toMatchObject({ at: now.toISOString() });
  });

  it('should not show yesterday mood as today', async () => {
    await h.character.checkIn(U, 'productive', at('2026-12-03', 10));
    const next = await snap('2026-12-04');
    expect(next.mood).toMatchObject({ value: 'productive', today: false });
  });

  it('should refuse an unknown mood and a disabled game', async () => {
    await expect(h.character.checkIn(U, 'happy', at('2026-12-04'))).rejects.toThrow(BadRequestException);
    h.settings.gamificationEnabled = false;
    await expect(h.character.checkIn(U, 'neutral', at('2026-12-04'))).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('HP with grace period (item 4)', () => {
  it('should start without charging anything before the game existed', async () => {
    const first = await snap('2026-12-01');
    expect(first.hp).toBe(100);
    expect(await hpEntries()).toHaveLength(0);
  });

  it('should lose a little per idle day only after the grace period, once per day', async () => {
    await snap('2026-12-01');
    const later = await snap('2026-12-06');
    // graça de 48 h (2 dias): 12-02 e 12-03 perdoados; 12-04 e 12-05 custam 5 cada
    const entries = await hpEntries();
    expect(entries.map((e) => e.dayKey)).toEqual(['2026-12-04', '2026-12-05']);
    expect(later.hp).toBe(90);
    await snap('2026-12-06', 20);
    expect(await hpEntries()).toHaveLength(2);
  });

  it('should not charge idle days when there was action inside the grace period', async () => {
    await snap('2026-12-01');
    await complete('2026-12-03');
    await snap('2026-12-06');
    // última ação em 12-03: 12-04 e 12-05 ainda estão na graça
    expect(await hpEntries()).toHaveLength(0);
  });

  it('should recover HP with completions, never above the maximum', async () => {
    await snap('2026-12-01');
    await snap('2026-12-08');
    const low = (await h.ledger.getState(U)).hp;
    expect(low).toBeLessThan(100);
    await complete('2026-12-08');
    expect((await h.ledger.getState(U)).hp).toBeGreaterThan(low);
    await complete('2026-12-08');
    await complete('2026-12-08');
    for (let i = 0; i < 40; i += 1) await complete('2026-12-08');
    expect((await h.ledger.getState(U)).hp).toBe(100);
  });

  it('should charge a day with an open task late beyond the grace period, even with action', async () => {
    await snap('2026-12-01');
    await h.taskModel.create({
      name: 'Atrasada',
      pomodorosPlanned: 1,
      deadline: new Date('2026-12-01T00:00:00Z'),
      isConcluded: false,
    });
    for (const day of ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']) await complete(day);
    await snap('2026-12-06');
    const entries = await hpEntries();
    // prazo 12-01 + graça de 2 dias: cobra a partir de 12-04
    expect(entries.map((e) => e.dayKey)).toEqual(['2026-12-04', '2026-12-05']);
    expect(entries[0].explanation).toEqual(['Uma tarefa vencida há mais que o período de graça']);
  });

  it('should not charge for a task already done that day, nor for a recurring template', async () => {
    await snap('2026-12-01');
    await h.taskModel.create({
      name: 'Feita',
      pomodorosPlanned: 1,
      deadline: new Date('2026-12-01T00:00:00Z'),
      isConcluded: true,
      statusUpdatedAt: at('2026-12-04', 9),
    });
    await h.taskModel.create({
      name: 'Molde de hábito',
      pomodorosPlanned: 1,
      deadline: new Date('2026-11-01T00:00:00Z'),
      recurringRule: { frequency: 'daily', interval: 1 },
      isRecurringInstance: false,
    });
    for (const day of ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']) await complete(day);
    await snap('2026-12-06');
    expect(await hpEntries()).toHaveLength(0);
  });

  it('should never take HP below 1', async () => {
    h.settings.hpLossPerDay = 25;
    h.settings.hpGraceHours = 12;
    await snap('2026-11-01');
    await snap('2026-11-20');
    expect((await snap('2026-11-30')).hp).toBe(1);
  });
});

describe('gentle mode and penalties switch (item 5)', () => {
  it('should forgive every loss in gentle mode and keep the gains', async () => {
    h.settings.gentleMode = true;
    await snap('2026-12-01');
    const later = await snap('2026-12-08');
    expect(later.hp).toBe(100);
    expect(later.modifiers).toContain('gentle');
    expect(await hpEntries()).toHaveLength(0);
  });

  it('should not charge again the days already settled in gentle mode when it is turned off', async () => {
    h.settings.gentleMode = true;
    await snap('2026-12-01');
    await snap('2026-12-08');
    h.settings.gentleMode = false;
    await snap('2026-12-08', 20);
    expect(await hpEntries()).toHaveLength(0);
  });

  it('should charge nothing with penalties off and not charge the past when turned back on', async () => {
    h.settings.penaltiesEnabled = false;
    await snap('2026-12-01');
    await snap('2026-12-08');
    h.settings.penaltiesEnabled = true;
    await snap('2026-12-08', 20);
    expect(await hpEntries()).toHaveLength(0);
  });

  it('should charge nothing while paused', async () => {
    await snap('2026-12-01');
    h.settings.gamificationPaused = true;
    expect((await snap('2026-12-08')).status).toBe('paused');
    h.settings.gamificationPaused = false;
    await snap('2026-12-08', 20);
    expect(await hpEntries()).toHaveLength(0);
  });

  it('should forgive the unsettled days when the game comes back from a pause', async () => {
    await snap('2026-12-01');
    await h.listener.onSettingsUpdated(new SettingsUpdatedEvent(U, { gamificationPaused: false }));
    // o "agora" do listener é o relógio real: o acerto passa a ser até ontem de hoje
    const state = await h.ledger.getState(U);
    expect(state.extra.hpSettledThrough).not.toBe('2026-11-30');
    await h.listener.onSettingsUpdated(new SettingsUpdatedEvent(U, {}));
  });
});
