import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import {
  XP_RULES,
  levelFromTotal,
  sessionXp,
  taskXp,
  xpToNextLevel,
} from '@src/player/player.levels';
import { PlayerService, RECENT_LIMIT, sanitizeEquipped } from '@src/player/player.service';
import { DEFAULT_PLAYER_ID, PlayerEventsListener } from '@src/player/listeners/player-events.listener';
import { PomodoroSessionLoggedEvent } from '@src/pomodoro/pomodoro.events';
import { CheckinDto, UpdateEquippedDto } from '@src/player/dto/player.dto';

describe('player levels', () => {
  it('should follow the 100·level^1.35 curve (same table as the frontend)', () => {
    expect([1, 2, 3, 5, 10, 20].map(xpToNextLevel)).toEqual([100, 255, 441, 878, 2239, 5707]);
    expect(xpToNextLevel(0)).toBe(100);
  });

  it('should turn total XP into level and XP inside the level', () => {
    expect(levelFromTotal(0)).toEqual({ level: 1, xp: 0, xpForNext: 100 });
    expect(levelFromTotal(99)).toEqual({ level: 1, xp: 99, xpForNext: 100 });
    expect(levelFromTotal(100)).toEqual({ level: 2, xp: 0, xpForNext: 255 });
    expect(levelFromTotal(354)).toEqual({ level: 2, xp: 254, xpForNext: 255 });
    expect(levelFromTotal(355)).toEqual({ level: 3, xp: 0, xpForNext: 441 });
  });

  it('should treat bad totals as zero', () => {
    expect(levelFromTotal(-50).level).toBe(1);
    expect(levelFromTotal(Number.NaN)).toEqual({ level: 1, xp: 0, xpForNext: 100 });
    expect(levelFromTotal(150.9).xp).toBe(50);
  });

  it('should give a task its experience with a minimum', () => {
    expect(taskXp(24)).toBe(24);
    expect(taskXp(3)).toBe(XP_RULES.taskMin);
    expect(taskXp(undefined)).toBe(XP_RULES.taskMin);
    expect(taskXp('50')).toBe(XP_RULES.taskMin);
    expect(taskXp(12.6)).toBe(13);
  });

  it('should pay only completed focus and sprint sessions', () => {
    expect(sessionXp('focus', true)).toBe(XP_RULES.focus);
    expect(sessionXp('sprint', true)).toBe(XP_RULES.sprint);
    expect(sessionXp('focus', false)).toBe(0);
    expect(sessionXp('short-break', true)).toBe(0);
    expect(sessionXp('long-break', true)).toBe(0);
  });
});

describe('sanitizeEquipped', () => {
  it('should set item ids, unset null or empty, and skip absent slots', () => {
    expect(sanitizeEquipped({ arma: 'espada-curta', capa: null, familiar: '' })).toEqual({
      set: { 'equipped.arma': 'espada-curta' },
      unset: { 'equipped.capa': '', 'equipped.familiar': '' },
    });
    expect(sanitizeEquipped({ capa: undefined })).toEqual({ set: {}, unset: {} });
    expect(sanitizeEquipped(null)).toEqual({ set: {}, unset: {} });
  });

  it('should ignore unknown slots and reject bad item ids', () => {
    expect(sanitizeEquipped({ coroa: 'x' } as any)).toEqual({ set: {}, unset: {} });
    expect(() => sanitizeEquipped({ arma: 'Espada Grande' })).toThrow(BadRequestException);
    expect(() => sanitizeEquipped({ arma: 'a'.repeat(41) })).toThrow('slot "arma"');
    expect(() => sanitizeEquipped({ arma: 7 } as any)).toThrow(BadRequestException);
  });
});

/** Modelos falsos do Mongoose: só o que o serviço chama. */
function makeModels(opts: { player?: Record<string, unknown>; recent?: Record<string, unknown>[] } = {}) {
  const chain = (rows: unknown[]) => ({
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(rows),
  });
  const players = {
    findOneAndUpdate: jest.fn().mockResolvedValue(opts.player ?? { userId: 'u1', totalXp: 0 }),
    updateOne: jest.fn().mockResolvedValue({}),
  };
  const ledger = {
    create: jest.fn().mockResolvedValue({}),
    find: jest.fn().mockReturnValue(chain(opts.recent ?? [])),
  };
  const checkins = { create: jest.fn().mockResolvedValue({}) };
  const service = new PlayerService(players as any, ledger as any, checkins as any);
  return { players, ledger, checkins, service };
}

describe('PlayerService', () => {
  it('should write the ledger entry and then add the XP to the total', async () => {
    const { players, ledger, service } = makeModels();
    await expect(service.award('u1', 'task', 't1', 24, 'Escrever relatório')).resolves.toBe(true);
    expect(ledger.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', source: 'task', sourceId: 't1', amount: 24, label: 'Escrever relatório' }),
    );
    expect(players.updateOne).toHaveBeenCalledWith({ userId: 'u1' }, { $inc: { totalXp: 24 } }, { upsert: true });
  });

  it('should not count the same source twice (duplicate key in the ledger)', async () => {
    const { players, ledger, service } = makeModels();
    ledger.create.mockRejectedValueOnce(Object.assign(new Error('E11000'), { code: 11000 }));
    await expect(service.award('u1', 'pomodoro', 'focus:x', 10)).resolves.toBe(false);
    expect(players.updateOne).not.toHaveBeenCalled();
  });

  it('should rethrow other ledger errors and skip empty awards', async () => {
    const { players, ledger, service } = makeModels();
    ledger.create.mockRejectedValueOnce(new Error('down'));
    await expect(service.award('u1', 'task', 't1', 10)).rejects.toThrow('down');
    await expect(service.award('u1', 'task', 't1', 0)).resolves.toBe(false);
    await expect(service.award('u1', 'task', '', 10)).resolves.toBe(false);
    expect(players.updateOne).not.toHaveBeenCalled();
  });

  it('should build the view from the total and the latest gains', async () => {
    const at = new Date('2026-12-04T10:00:00.000Z');
    const { ledger, service } = makeModels({
      player: { userId: 'u1', totalXp: 130, mood: 'produtivo', moodAt: at, equipped: { arma: 'espada' } },
      recent: [{ source: 'task', sourceId: 't1', amount: 30, label: 'A', at }],
    });
    await expect(service.view('u1')).resolves.toEqual({
      level: 2,
      xp: 30,
      xpForNext: 255,
      totalXp: 130,
      mood: 'produtivo',
      moodAt: at.toISOString(),
      equipped: { arma: 'espada' },
      recent: [{ source: 'task', sourceId: 't1', amount: 30, label: 'A', at: at.toISOString() }],
    });
    expect(ledger.find.mock.results[0].value.limit).toHaveBeenCalledWith(RECENT_LIMIT);
  });

  it('should default a fresh hero to neutral with nothing equipped', async () => {
    const { service } = makeModels({ player: { userId: 'u1' } });
    await expect(service.view('u1')).resolves.toMatchObject({
      level: 1,
      xp: 0,
      totalXp: 0,
      mood: 'neutro',
      moodAt: null,
      equipped: {},
      recent: [],
    });
  });

  it('should save the mood and keep the check-in history', async () => {
    const { players, checkins, service } = makeModels();
    await service.checkin('u1', 'distracao');
    expect(players.updateOne).toHaveBeenCalledWith(
      { userId: 'u1' },
      { $set: { mood: 'distracao', moodAt: expect.any(Date) } },
      { upsert: true },
    );
    expect(checkins.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', mood: 'distracao' }));
    await expect(service.checkin('u1', 'feliz')).rejects.toThrow(BadRequestException);
  });

  it('should equip and unequip in one update, and skip the write when nothing changes', async () => {
    const { players, service } = makeModels();
    await service.setEquipped('u1', { arma: 'espada', capa: null });
    expect(players.updateOne).toHaveBeenCalledWith(
      { userId: 'u1' },
      { $set: { 'equipped.arma': 'espada' }, $unset: { 'equipped.capa': '' } },
      { upsert: true },
    );
    players.updateOne.mockClear();
    await service.setEquipped('u1', {});
    expect(players.updateOne).not.toHaveBeenCalled();
  });
});

describe('PlayerEventsListener', () => {
  const setup = () => {
    const playerService = { award: jest.fn().mockResolvedValue(true) };
    return { playerService, listener: new PlayerEventsListener(playerService as any) };
  };

  it('should give a completed task its experience, to the default user', async () => {
    const { playerService, listener } = setup();
    await listener.handleTaskCompleted({ task: { _id: 'abc', name: 'Relatório', experience: 24 } } as any);
    expect(playerService.award).toHaveBeenCalledWith(DEFAULT_PLAYER_ID, 'task', 'abc', 24, 'Relatório');
  });

  it('should give at least the minimum for a task without experience', async () => {
    const { playerService, listener } = setup();
    await listener.handleTaskCompleted({ task: { _id: 'abc', name: 'X' } } as any);
    expect(playerService.award).toHaveBeenCalledWith(DEFAULT_PLAYER_ID, 'task', 'abc', XP_RULES.taskMin, 'X');
  });

  it('should pay completed focus sessions keyed by kind and start time', async () => {
    const { playerService, listener } = setup();
    const startedAt = new Date('2026-12-04T09:00:00.000Z');
    await listener.handleSessionLogged(new PomodoroSessionLoggedEvent('u1', 'focus', true, startedAt, 't1'));
    expect(playerService.award).toHaveBeenCalledWith(
      'u1',
      'pomodoro',
      'focus:2026-12-04T09:00:00.000Z',
      XP_RULES.focus,
      'Pomodoro de foco',
    );
  });

  it('should ignore breaks and unfinished sessions', async () => {
    const { playerService, listener } = setup();
    const t = new Date();
    await listener.handleSessionLogged(new PomodoroSessionLoggedEvent('u1', 'focus', false, t, null));
    await listener.handleSessionLogged(new PomodoroSessionLoggedEvent('u1', 'short-break', true, t, null));
    expect(playerService.award).not.toHaveBeenCalled();
  });

  it('should log and swallow failures so the task flow is never broken', async () => {
    const { playerService, listener } = setup();
    playerService.award.mockRejectedValue(new Error('down'));
    const spy = jest.spyOn((listener as any).logger, 'error').mockImplementation(() => undefined);
    await expect(listener.handleTaskCompleted({ task: { _id: 'a', name: 'X' } } as any)).resolves.toBeUndefined();
    await expect(
      listener.handleSessionLogged(new PomodoroSessionLoggedEvent('u1', 'sprint', true, new Date(), null)),
    ).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('player DTOs', () => {
  it('should accept only the three moods', async () => {
    expect(await validate(plainToInstance(CheckinDto, { mood: 'produtivo' }))).toHaveLength(0);
    expect(await validate(plainToInstance(CheckinDto, { mood: 'feliz' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(CheckinDto, {}))).not.toHaveLength(0);
  });

  it('should accept item ids and null, and reject long or non-text values', async () => {
    expect(await validate(plainToInstance(UpdateEquippedDto, { arma: 'espada', capa: null }))).toHaveLength(0);
    expect(await validate(plainToInstance(UpdateEquippedDto, {}))).toHaveLength(0);
    expect(await validate(plainToInstance(UpdateEquippedDto, { arma: 'a'.repeat(41) }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(UpdateEquippedDto, { familiar: 3 }))).not.toHaveLength(0);
  });
});
