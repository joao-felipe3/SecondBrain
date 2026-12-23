import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import {
  MOOD_FROM_CHARACTER,
  MOOD_TO_CHARACTER,
  levelFromTotal,
  xpToNextLevel,
} from '@src/player/player.levels';
import { PlayerService, RECENT_LIMIT, sanitizeEquipped } from '@src/player/player.service';
import { CheckinDto, UpdateEquippedDto } from '@src/player/dto/player.dto';
import { xpToNextLevel as gameCurve } from '@src/gamification/rules/reward-rules.util';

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

  it('should use the one curve of the game (gamification)', () => {
    for (const level of [1, 2, 7, 30]) expect(xpToNextLevel(level)).toBe(gameCurve(level));
  });

  it('should translate the hero moods to and from the check-in moods', () => {
    expect(MOOD_TO_CHARACTER).toEqual({
      produtivo: 'productive',
      neutro: 'neutral',
      distracao: 'distracted',
    });
    for (const [hero, game] of Object.entries(MOOD_TO_CHARACTER)) {
      expect(MOOD_FROM_CHARACTER[game]).toBe(hero);
    }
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

/** O herói lê a gamificação: modelo de equipamento falso, snapshot e razão falsos. */
function makeService(
  opts: {
    player?: Record<string, unknown>;
    snapshot?: Record<string, unknown>;
    recent?: Record<string, unknown>[];
  } = {},
) {
  const players = {
    findOneAndUpdate: jest.fn().mockResolvedValue(opts.player ?? { userId: 'u1' }),
    updateOne: jest.fn().mockResolvedValue({}),
  };
  const character = {
    snapshot: jest.fn().mockResolvedValue({ xp: 0, mood: null, ...(opts.snapshot ?? {}) }),
    checkIn: jest.fn().mockResolvedValue({}),
  };
  const ledger = { recent: jest.fn().mockResolvedValue(opts.recent ?? []) };
  const service = new PlayerService(players as any, character as any, ledger as any);
  return { players, character, ledger, service };
}

describe('PlayerService (a fachada do herói sobre a gamificação)', () => {
  const at = new Date('2026-12-04T10:00:00.000Z');

  it('should build the view from the game snapshot, the equipment and the latest XP gains', async () => {
    const { service, ledger } = makeService({
      player: { userId: 'u1', equipped: { arma: 'espada' } },
      snapshot: { xp: 130, mood: { value: 'productive', at: at.toISOString() } },
      recent: [
        {
          kind: 'task-completed',
          source: { refId: 't1' },
          idempotencyKey: 'task.completed:t1',
          deltas: { xp: 30, coins: 6, hp: 3 },
          explanation: ['Tarefa concluída', 'Tarefa difícil'],
          createdAt: at,
        },
        {
          kind: 'hp-change',
          idempotencyKey: 'hp.day:u1:2026-12-03',
          deltas: { xp: 0, coins: 0, hp: -5 },
          explanation: ['Dia sem ação'],
          createdAt: at,
        },
        {
          kind: 'mission',
          idempotencyKey: 'mission:u1:2026-12-04:d-tasks-3',
          deltas: { xp: 15, coins: 4, hp: 0 },
          explanation: [],
          occurredAt: at,
        },
      ],
    });
    await expect(service.view('u1')).resolves.toEqual({
      level: 2,
      xp: 30,
      xpForNext: 255,
      totalXp: 130,
      mood: 'produtivo',
      moodAt: at.toISOString(),
      equipped: { arma: 'espada' },
      recent: [
        {
          source: 'task-completed',
          sourceId: 't1',
          amount: 30,
          label: 'Tarefa concluída',
          at: at.toISOString(),
        },
        {
          source: 'mission',
          sourceId: 'mission:u1:2026-12-04:d-tasks-3',
          amount: 15,
          label: '',
          at: at.toISOString(),
        },
      ],
    });
    expect(ledger.recent).toHaveBeenCalledWith('u1', 20);
  });

  it('should show at most the latest gains', async () => {
    const recent = Array.from({ length: 12 }, (_, i) => ({
      kind: 'focus-session',
      idempotencyKey: `k${i}`,
      deltas: { xp: 10 },
      explanation: ['Foco completo'],
      createdAt: at,
    }));
    const { service } = makeService({ recent });
    expect((await service.view('u1')).recent).toHaveLength(RECENT_LIMIT);
  });

  it('should default a fresh hero to neutral with nothing equipped', async () => {
    const { service } = makeService();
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

  it('should send the check-in to the game with the translated mood', async () => {
    const { character, service } = makeService();
    await service.checkin('u1', 'distracao');
    expect(character.checkIn).toHaveBeenCalledWith('u1', 'distracted', expect.any(Date), undefined);
    await expect(service.checkin('u1', 'feliz')).rejects.toThrow(BadRequestException);
    expect(character.checkIn).toHaveBeenCalledTimes(1);
  });

  it('should pass the game refusal through (one check-in per hour)', async () => {
    const { character, service } = makeService();
    character.checkIn.mockRejectedValueOnce(new Error('Você já marcou há pouco.'));
    await expect(service.checkin('u1', 'neutro')).rejects.toThrow('Você já marcou há pouco.');
  });

  it('should equip and unequip in one update, and skip the write when nothing changes', async () => {
    const { players, service } = makeService();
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

describe('player DTOs', () => {
  it('should accept only the three moods', async () => {
    expect(await validate(plainToInstance(CheckinDto, { mood: 'produtivo' }))).toHaveLength(0);
    expect(await validate(plainToInstance(CheckinDto, { mood: 'feliz' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(CheckinDto, {}))).not.toHaveLength(0);
  });

  it('should accept item ids and null, and reject long or non-text values', async () => {
    expect(
      await validate(plainToInstance(UpdateEquippedDto, { arma: 'espada', capa: null })),
    ).toHaveLength(0);
    expect(await validate(plainToInstance(UpdateEquippedDto, {}))).toHaveLength(0);
    expect(
      await validate(plainToInstance(UpdateEquippedDto, { arma: 'a'.repeat(41) })),
    ).not.toHaveLength(0);
    expect(await validate(plainToInstance(UpdateEquippedDto, { familiar: 3 }))).not.toHaveLength(0);
  });
});
