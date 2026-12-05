import {
  applyEntry,
  foldEntries,
  initialTotals,
} from '@src/gamification/rules/character-projection.util';
import { applyModifiers, type RewardModifier } from '@src/gamification/rules/reward-modifiers';
import {
  addDays,
  diffDays,
  localDayKey,
  monthOf,
  normalizeTzOffset,
} from '@src/gamification/rules/game-days.util';

describe('character projection', () => {
  it('should start with full HP and nothing else', () => {
    expect(initialTotals(100)).toEqual({ xp: 0, coins: 0, hp: 100, maxHp: 100, entries: 0 });
  });

  it('should add XP and coins and count the entries', () => {
    const totals = applyEntry(initialTotals(100), { xp: 30, coins: 6 });
    expect(totals).toEqual({ xp: 30, coins: 6, hp: 100, maxHp: 100, entries: 1 });
  });

  it('should keep HP between 1 and the maximum', () => {
    let totals = applyEntry(initialTotals(100), { hp: -500 });
    expect(totals.hp).toBe(1);
    totals = applyEntry(totals, { hp: 1000 });
    expect(totals.hp).toBe(100);
  });

  it('should never let XP or coins go negative', () => {
    const totals = applyEntry(initialTotals(100), { xp: -5, coins: -5 });
    expect(totals.xp).toBe(0);
    expect(totals.coins).toBe(0);
  });

  it('should ignore non-numeric deltas', () => {
    const totals = applyEntry(initialTotals(100), { xp: Number.NaN, coins: undefined });
    expect(totals.xp).toBe(0);
    expect(totals.entries).toBe(1);
  });

  it('should give the same result folding at once or one entry at a time (rebuild = incremental)', () => {
    const entries = [
      { deltas: { xp: 20, coins: 4, hp: 0 } },
      { deltas: { xp: 0, coins: 0, hp: -30 } },
      { deltas: { xp: 0, coins: -2, hp: 0 } },
      { deltas: { xp: 50, coins: 10, hp: 10 } },
      { deltas: null },
    ];
    let incremental = initialTotals(100);
    for (const entry of entries) incremental = applyEntry(incremental, entry.deltas ?? {});
    expect(foldEntries(entries, 100)).toEqual(incremental);
    expect(incremental).toEqual({ xp: 70, coins: 12, hp: 80, maxHp: 100, entries: 5 });
  });
});

describe('reward modifiers', () => {
  const reward = { xp: 10, coins: 2, hp: -5, explanation: ['Tarefa concluída'] };
  const ctx = { source: 'task-completed' as const, dayKey: '2026-12-04', seed: 'k' };

  const double: RewardModifier = {
    id: 'double',
    applies: () => true,
    apply: (r) => ({ ...r, xp: r.xp * 2, explanation: [...r.explanation, 'Dobro'] }),
  };
  const noLoss: RewardModifier = {
    id: 'no-loss',
    applies: (c) => c.source === 'task-completed',
    apply: (r) => ({ ...r, hp: Math.max(0, r.hp) }),
  };
  const neverApplies: RewardModifier = {
    id: 'never',
    applies: () => false,
    apply: () => ({ xp: 999, coins: 999, hp: 999, explanation: [] }),
  };
  const noop: RewardModifier = { id: 'noop', applies: () => true, apply: (r) => r };

  it('should apply the modifiers in order and list the ones that changed something', () => {
    const result = applyModifiers(reward, ctx, [double, neverApplies, noLoss, noop]);
    expect(result.reward).toEqual({
      xp: 20,
      coins: 2,
      hp: 0,
      explanation: ['Tarefa concluída', 'Dobro'],
    });
    expect(result.applied).toEqual(['double', 'no-loss']);
  });

  it('should not mutate the original reward', () => {
    applyModifiers(reward, ctx, [double, noLoss]);
    expect(reward).toEqual({ xp: 10, coins: 2, hp: -5, explanation: ['Tarefa concluída'] });
  });

  it('should protect the original even from a modifier that edits in place', () => {
    const original = { xp: 1, coins: 0, hp: 0, explanation: ['a'] };
    const sloppy: RewardModifier = {
      id: 'sloppy',
      applies: () => true,
      apply: (r) => {
        r.explanation.push('b');
        return r;
      },
    };
    applyModifiers(original, ctx, [sloppy]);
    expect(original.explanation).toEqual(['a']);
  });

  it('should return the reward untouched with no modifiers', () => {
    expect(applyModifiers(reward, ctx, [])).toEqual({ reward, applied: [] });
  });
});

describe('game days', () => {
  it('should use the client offset to find the local day', () => {
    // 01:30 UTC do dia 5 ainda é 22:30 do dia 4 no Brasil (offset 180).
    expect(localDayKey('2026-12-05T01:30:00.000Z', 180)).toBe('2026-12-04');
    expect(localDayKey('2026-12-05T01:30:00.000Z', 0)).toBe('2026-12-05');
  });

  it('should reject offsets out of range', () => {
    expect(normalizeTzOffset(180)).toBe(180);
    expect(normalizeTzOffset(-840)).toBe(-840);
    expect(normalizeTzOffset(840)).toBe(840);
    expect(normalizeTzOffset(841)).toBe(0);
    expect(normalizeTzOffset('abc')).toBe(0);
    expect(normalizeTzOffset(1.5)).toBe(0);
  });

  it('should add and diff days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-30', '2027-01-02')).toBe(3);
    expect(monthOf('2026-12-04')).toBe('2026-12');
  });
});
