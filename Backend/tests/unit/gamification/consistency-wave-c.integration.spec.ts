import { Types } from 'mongoose';
import { BadRequestException } from '@nestjs/common';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent, TaskRecurringSkippedEvent } from '@src/shared/events';
import { PomodoroSessionLoggedEvent } from '@src/shared/events';
import { SettingsUpdatedEvent } from '@src/shared/events';

jest.setTimeout(90_000);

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
  // sem perda de HP nos testes de consistência (o HP tem os testes dele)
  h.settings.penaltiesEnabled = false;
});

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00.000Z`);
const snap = (day: string, hour = 20): Promise<any> => h.character.snapshot(U, {}, at(day, hour));
const complete = (day: string, over: Record<string, unknown> = {}) =>
  h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id: new Types.ObjectId(), difficult: 2, pomodorosPlanned: 1, ...over },
      undefined,
      0,
      at(day, 15),
    ),
  );
// cada foco começa num minuto diferente: o mesmo início é a mesma sessão (a fila pode reenviar)
let focusMinute = 0;
const focus = (day: string, over: Record<string, unknown> = {}) =>
  h.listener.onSessionLogged(
    new PomodoroSessionLoggedEvent(U, {
      id: new Types.ObjectId().toString(),
      taskId: 't',
      kind: 'focus',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      startedAt: new Date(at(day, 14).getTime() + (focusMinute += 1) * 60_000),
      endedAt: at(day, 14),
      ...over,
    } as any),
  );

describe('custo da ficha', () => {
  it('não repete a mesma pergunta ao banco e lê o estado poucas vezes', async () => {
    await snap('2026-12-01');
    await complete('2026-12-01');
    // a primeira leitura depois da ação paga as missões e conquistas; a seguinte só lê
    await snap('2026-12-01');
    const count = jest.spyOn(h.ledger, 'count');
    const state = jest.spyOn(h.ledger, 'getState');
    await snap('2026-12-01');
    const asked = count.mock.calls.map(([, filter]) => JSON.stringify(filter));
    const lifetime = asked.filter((filter) => filter === JSON.stringify({ kind: 'task-completed' }));
    const reads = state.mock.calls.length;
    count.mockRestore();
    state.mockRestore();
    expect(lifetime).toHaveLength(1);
    expect(reads).toBeLessThanOrEqual(4);
  });
});

describe('daily streak with freezes (items 10 and 19)', () => {
  it('should count days in a row with action, today included once there is action', async () => {
    await snap('2026-12-01');
    await complete('2026-12-01');
    await complete('2026-12-02');
    await focus('2026-12-03');
    const s = await snap('2026-12-03');
    expect(s.streak).toMatchObject({ current: 3, best: 3, today: true });
    const next = await snap('2026-12-04', 9);
    expect(next.streak).toMatchObject({ current: 3, today: false });
  });

  it('should spend a freeze on an empty day and keep the streak, at most N per month', async () => {
    h.settings.streakFreezesPerMonth = 1;
    await snap('2026-12-01');
    await complete('2026-12-01');
    await complete('2026-12-02');
    // 12-03 vazio: gasta o único congelamento do mês; 12-05 vazio: quebra
    await complete('2026-12-04');
    await complete('2026-12-06');
    const s = await snap('2026-12-06');
    const freezes = await h.ledgerModel.find({ kind: 'streak-freeze' }).lean();
    expect(freezes.map((f) => f.dayKey)).toEqual(['2026-12-03']);
    expect(s.streak).toMatchObject({ current: 1, best: 3, freezesLeft: 0, freezesPerMonth: 1 });
  });

  it('should give the freezes back in a new month', async () => {
    h.settings.streakFreezesPerMonth = 1;
    await snap('2026-11-28');
    await complete('2026-11-28');
    await complete('2026-11-30');
    const end = await snap('2026-11-30');
    expect(end.streak).toMatchObject({ freezesLeft: 0 });
    const december = await snap('2026-12-01');
    expect(december.streak).toMatchObject({ freezesLeft: 1, current: 2 });
  });

  it('should not spend a freeze on a zero streak', async () => {
    await snap('2026-12-01');
    await snap('2026-12-05');
    expect(await h.ledgerModel.countDocuments({ kind: 'streak-freeze' })).toBe(0);
  });

  it('should keep the streak on a day with a skipped habit occurrence, without XP', async () => {
    h.settings.streakFreezesPerMonth = 0;
    await snap('2026-12-01');
    await complete('2026-12-01');
    await h.listener.onRecurringSkipped(
      new TaskRecurringSkippedEvent({ _id: new Types.ObjectId() }, undefined, at('2026-12-02')),
    );
    await complete('2026-12-03');
    const s = await snap('2026-12-03');
    expect(s.streak).toMatchObject({ current: 2 });
    const [skip] = await h.ledgerModel.find({ kind: 'habit-skipped' }).lean();
    expect(skip.deltas).toEqual({ xp: 0, coins: 0, hp: 0 });
  });

  it('should freeze the streak while paused and after coming back', async () => {
    h.settings.streakFreezesPerMonth = 0;
    await snap('2026-12-01');
    await complete('2026-12-01');
    h.settings.gamificationPaused = true;
    await snap('2026-12-05');
    h.settings.gamificationPaused = false;
    await complete('2026-12-05');
    expect((await snap('2026-12-05')).streak).toMatchObject({ current: 2 });
  });

  it('should not break the streak for days that passed during a pause never read', async () => {
    h.settings.streakFreezesPerMonth = 0;
    await snap('2026-12-01');
    await complete('2026-12-01');
    await complete('2026-12-02');
    await snap('2026-12-02');
    await h.listener.onSettingsUpdated(new SettingsUpdatedEvent(U, { gamificationPaused: false }));
    const state = await h.ledger.getState(U);
    expect(state.extra.streakSettledThrough).not.toBe('2026-12-01');
  });
});

describe('missions (item 10)', () => {
  it('should show 3 daily and 3 weekly missions with progress', async () => {
    const s = await snap('2026-12-09');
    expect(s.missions.daily).toHaveLength(3);
    expect(s.missions.weekly).toHaveLength(3);
    expect(s.missions.daily.every((m: any) => m.period === 'day' && m.current === 0)).toBe(true);
  });

  it('should pay a completed mission once', async () => {
    for (let i = 0; i < 4; i += 1) await complete('2026-12-09', { difficult: 4, pomodorosDid: 4 });
    for (let i = 0; i < 3; i += 1)
      await focus('2026-12-09', { actualSeconds: 3000, plannedSeconds: 3000 });
    await h.character.checkIn(U, 'productive', at('2026-12-09', 16));
    const s = await snap('2026-12-09');
    expect(s.missions.daily.every((m: any) => m.done)).toBe(true);
    const paid = await h.ledgerModel.find({ kind: 'mission' }).lean();
    expect(paid.filter((e) => e.meta.period === '2026-12-09')).toHaveLength(3);
    await snap('2026-12-09', 21);
    expect(await h.ledgerModel.countDocuments({ kind: 'mission' })).toBe(paid.length);
    expect(paid[0].explanation[0]).toMatch(/^Missão cumprida: /);
  });

  it('should pay yesterday missions when the app is opened only the next day', async () => {
    for (let i = 0; i < 4; i += 1) await complete('2026-12-08', { difficult: 4, pomodorosDid: 4 });
    for (let i = 0; i < 3; i += 1)
      await focus('2026-12-08', { actualSeconds: 3000, plannedSeconds: 3000 });
    await snap('2026-12-09');
    const paid = await h.ledgerModel.find({ kind: 'mission', 'meta.period': '2026-12-08' }).lean();
    expect(paid.length).toBeGreaterThan(0);
    expect(paid.every((e) => e.dayKey === '2026-12-08')).toBe(true);
  });

  it('should not pay missions while paused', async () => {
    h.settings.gamificationPaused = true;
    await h.character.checkIn(U, 'neutral', at('2026-12-09', 10));
    await snap('2026-12-09');
    expect(await h.ledgerModel.countDocuments({ kind: 'mission' })).toBe(0);
  });
});

describe('achievements (item 8)', () => {
  it('should unlock by evidence, once, with a little XP', async () => {
    await complete('2026-12-09');
    const s = await snap('2026-12-09');
    const first = s.achievements.find((a: any) => a.id === 'first-task');
    expect(first).toMatchObject({ unlocked: true, current: 1, target: 1 });
    expect(s.achievements.find((a: any) => a.id === 'focus-10')).toMatchObject({
      unlocked: false,
      current: 0,
      target: 10,
    });
    await snap('2026-12-09', 22);
    const entries = await h.ledgerModel.find({ kind: 'achievement' }).lean();
    expect(entries.filter((e) => e.meta.achievementId === 'first-task')).toHaveLength(1);
    expect(entries[0].explanation).toEqual(['Conquista: Primeiro contrato']);
  });

  it('should count hard tasks on different days for the constancy achievement', async () => {
    for (const day of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
      await complete(day, { difficult: 4 });
      await complete(day, { difficult: 4 });
    }
    let s = await snap('2026-12-04');
    expect(s.achievements.find((a: any) => a.id === 'hard-days-5')).toMatchObject({
      unlocked: false,
      current: 4,
    });
    await complete('2026-12-05', { difficult: 3 });
    s = await snap('2026-12-05');
    expect(s.achievements.find((a: any) => a.id === 'hard-days-5')).toMatchObject({ unlocked: true });
  });

  it('should count only hard tasks (difficulty 3+) as hard', async () => {
    for (let i = 0; i < 5; i += 1) await complete('2026-12-09', { difficult: 2 });
    await complete('2026-12-09', { difficult: 3 });
    const s = await snap('2026-12-09');
    expect(s.achievements.find((a: any) => a.id === 'hard-5')).toMatchObject({ current: 1 });
  });

  it('should not unlock while paused', async () => {
    await complete('2026-12-09');
    h.settings.gamificationPaused = true;
    const s = await snap('2026-12-09');
    expect(s.achievements.find((a: any) => a.id === 'first-task')).toMatchObject({ unlocked: false });
  });
});

describe('small wins mode (item 20)', () => {
  it('should be offered after 3 days without completions, never on a new game', async () => {
    expect((await snap('2026-12-01')).smallWins).toMatchObject({ offered: false, active: false });
    expect((await snap('2026-12-05')).smallWins).toMatchObject({ offered: true });
  });

  it('should not be offered when one of the last 3 days had a completion', async () => {
    await snap('2026-12-01');
    await complete('2026-12-03');
    expect((await snap('2026-12-05')).smallWins).toMatchObject({ offered: false });
  });

  it('should start for the chosen hours, ease the missions and double easy tasks', async () => {
    await snap('2026-12-01');
    await h.consistency.startSmallWins(U, 48, at('2026-12-05', 10));
    const s = await snap('2026-12-05', 11);
    expect(s.smallWins).toMatchObject({
      active: true,
      offered: false,
      until: '2026-12-07T10:00:00.000Z',
    });
    expect(s.missions.daily.map((m: any) => m.id)).toEqual(['s-task-1', 's-focus-1', 's-check-in']);
    expect(s.modifiers).toContain('small-wins');

    await complete('2026-12-05', { difficult: 1 });
    await complete('2026-12-05', { difficult: 4 });
    const [easy, hard] = await h.ledgerModel
      .find({ kind: 'task-completed' })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    expect(easy.modifiers).toContain('small-wins');
    expect(hard.modifiers).not.toContain('small-wins');

    // depois da janela, acaba sozinho
    expect((await snap('2026-12-07', 11)).smallWins).toMatchObject({ active: false });
  });

  it('should refuse other durations, and stop on request without offering again for a few days', async () => {
    await expect(h.consistency.startSmallWins(U, 12)).rejects.toThrow(BadRequestException);
    await snap('2026-12-01');
    await h.consistency.startSmallWins(U, 24, at('2026-12-05', 10));
    await h.consistency.stopSmallWins(U, at('2026-12-05', 12));
    expect((await snap('2026-12-05', 13)).smallWins).toMatchObject({ active: false, offered: false });
    expect((await snap('2026-12-08', 13)).smallWins).toMatchObject({ offered: true });
  });
});
