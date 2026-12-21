import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CHECK_IN_COOLDOWN_MINUTES,
  MOODS,
  isMood,
  minutesUntilNextCheckIn,
  moodView,
} from '@src/gamification/rules/check-in.util';
import { CheckInDto } from '@src/gamification/dto/character.dto';
import { activeModifiers, gentleModifier } from '@src/gamification/rules/active-modifiers';

const NOW = new Date('2026-12-04T15:00:00.000Z');

describe('check-in rules', () => {
  it('should know the three moods', () => {
    expect(MOODS).toEqual(['productive', 'neutral', 'distracted']);
    expect(isMood('neutral')).toBe(true);
    expect(isMood('happy')).toBe(false);
  });

  it('should count the minutes until the next check-in', () => {
    expect(minutesUntilNextCheckIn(null, NOW)).toBe(0);
    expect(minutesUntilNextCheckIn('not a date', NOW)).toBe(0);
    expect(minutesUntilNextCheckIn(new Date('2026-12-04T14:30:00Z'), NOW)).toBe(30);
    expect(minutesUntilNextCheckIn(new Date('2026-12-04T14:00:00Z'), NOW)).toBe(0);
    expect(minutesUntilNextCheckIn(new Date('2026-12-04T14:59:30Z'), NOW)).toBe(
      CHECK_IN_COOLDOWN_MINUTES,
    );
    // relógio do servidor voltou: não trava ninguém
    expect(minutesUntilNextCheckIn(new Date('2026-12-04T16:00:00Z'), NOW)).toBe(0);
  });

  it('should show the stored mood with its label and whether it is from today (local day)', () => {
    expect(moodView({ value: 'productive', at: '2026-12-04T10:00:00Z' }, NOW, 0)).toEqual({
      value: 'productive',
      label: 'Produtivo',
      at: '2026-12-04T10:00:00.000Z',
      today: true,
      nextInMinutes: 0,
    });
    // 01:00 UTC do dia 4 ainda é dia 3 no Brasil
    expect(moodView({ value: 'neutral', at: '2026-12-04T01:00:00Z' }, NOW, 180)?.today).toBe(false);
  });

  it('should ignore a broken stored mood', () => {
    expect(moodView(null, NOW, 0)).toBeNull();
    expect(moodView({ value: 'happy' as any, at: '2026-12-04T10:00:00Z' }, NOW, 0)).toBeNull();
    expect(moodView({ value: 'neutral', at: 'x' }, NOW, 0)).toBeNull();
    expect(moodView({ value: 'neutral' }, NOW, 0)).toBeNull();
  });

  it('should validate the check-in body', async () => {
    const errorsOf = async (plain: object) =>
      (await validate(plainToInstance(CheckInDto, plain))).map((e) => e.property);
    expect(await errorsOf({ mood: 'distracted' })).toEqual([]);
    expect(await errorsOf({ mood: 'sad' })).toEqual(['mood']);
    expect(await errorsOf({})).toEqual(['mood']);
  });
});

describe('gentle mode modifier', () => {
  it('should turn losses into zero and leave gains alone', () => {
    const ctx = { source: 'hp-change' as const, dayKey: '2026-12-04', seed: 'k' };
    expect(gentleModifier.apply({ xp: 0, coins: 0, hp: -5, explanation: [] }, ctx)).toEqual({
      xp: 0,
      coins: 0,
      hp: 0,
      explanation: ['Modo Gentil: sem perda de vida'],
    });
    const gain = { xp: 10, coins: 2, hp: 3, explanation: ['x'] };
    expect(gentleModifier.apply(gain, ctx)).toBe(gain);
  });

  it('should be active only when the setting is on', () => {
    expect(activeModifiers({ gentleMode: true, deepFocusBonus: 0 }).map((m) => m.id)).toEqual([
      'anchor-combo',
      'class-adventurer',
      'gentle',
    ]);
    expect(activeModifiers({ gentleMode: false, deepFocusBonus: 0 }).map((m) => m.id)).toEqual([
      'anchor-combo',
      'class-adventurer',
    ]);
  });
});
