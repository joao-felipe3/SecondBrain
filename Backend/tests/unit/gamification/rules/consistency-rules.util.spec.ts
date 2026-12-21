import {
  ACHIEVEMENTS,
  DAILY_MISSIONS,
  SMALL_WINS_TUNING,
  WEEKLY_MISSIONS,
  advanceStreak,
  criterionProgress,
  displayedStreak,
  isSmallWinsDuration,
  pickMissions,
  shouldOfferSmallWins,
} from '@src/gamification/rules/consistency-rules.util';
import {
  activeModifiers,
  smallWinsActive,
  smallWinsModifier,
} from '@src/gamification/rules/active-modifiers';

describe('missions catalog and pick', () => {
  it('should have unique ids and positive targets and rewards', () => {
    const all = [...DAILY_MISSIONS, ...WEEKLY_MISSIONS];
    expect(new Set(all.map((m) => m.id)).size).toBe(all.length);
    for (const m of all) {
      expect(m.target).toBeGreaterThan(0);
      expect(m.xp).toBeGreaterThan(0);
    }
  });

  it('should pick the same missions for the same seed and different ones across seeds', () => {
    const a = pickMissions(DAILY_MISSIONS, 3, 'ana:dia:2026-12-04').map((m) => m.id);
    expect(pickMissions(DAILY_MISSIONS, 3, 'ana:dia:2026-12-04').map((m) => m.id)).toEqual(a);
    expect(a).toHaveLength(3);
    expect(new Set(a).size).toBe(3);
    const seen = new Set<string>();
    for (let d = 1; d <= 20; d += 1) {
      seen.add(
        pickMissions(DAILY_MISSIONS, 3, `ana:dia:2026-12-${d}`)
          .map((m) => m.id)
          .join(),
      );
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('should not pick more than the catalog has', () => {
    expect(pickMissions(DAILY_MISSIONS, 99, 's')).toHaveLength(DAILY_MISSIONS.length);
    expect(pickMissions(DAILY_MISSIONS, -1, 's')).toEqual([]);
  });
});

describe('criterionProgress', () => {
  it('should cap the progress at the target and tell when it is done', () => {
    expect(criterionProgress({ metric: 'tasks', target: 3 }, 1)).toEqual({
      current: 1,
      target: 3,
      done: false,
    });
    expect(criterionProgress({ metric: 'tasks', target: 3 }, 3)).toEqual({
      current: 3,
      target: 3,
      done: true,
    });
    expect(criterionProgress({ metric: 'tasks', target: 3 }, 10)).toEqual({
      current: 3,
      target: 3,
      done: true,
    });
    expect(criterionProgress({ metric: 'tasks', target: 0 }, Number.NaN)).toEqual({
      current: 0,
      target: 1,
      done: false,
    });
  });

  it('should have an evidence-based catalog of achievements', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.every((a) => a.name && a.description && a.target > 0)).toBe(true);
  });
});

describe('streak', () => {
  it('should count actions, keep protected and frozen days, and break on a missed day', () => {
    let s = { current: 0, best: 0 };
    s = advanceStreak(s, 'action');
    s = advanceStreak(s, 'action');
    expect(s).toEqual({ current: 2, best: 2 });
    s = advanceStreak(s, 'frozen');
    s = advanceStreak(s, 'protected');
    expect(s).toEqual({ current: 2, best: 2 });
    s = advanceStreak(s, 'missed');
    expect(s).toEqual({ current: 0, best: 2 });
    s = advanceStreak(s, 'action');
    expect(s).toEqual({ current: 1, best: 2 });
  });

  it('should show today in the streak only after an action today', () => {
    expect(displayedStreak({ current: 4, best: 4 }, false)).toEqual({ current: 4, best: 4 });
    expect(displayedStreak({ current: 4, best: 4 }, true)).toEqual({ current: 5, best: 5 });
    expect(displayedStreak({ current: 1, best: 9 }, true)).toEqual({ current: 2, best: 9 });
  });
});

describe('small wins mode', () => {
  it('should be offered only after the low days in a row', () => {
    const low = SMALL_WINS_TUNING.lowDays;
    expect(shouldOfferSmallWins(Array(low).fill(0))).toBe(true);
    expect(shouldOfferSmallWins([5, ...Array(low).fill(0)])).toBe(true);
    expect(shouldOfferSmallWins([...Array(low - 1).fill(0), 1])).toBe(false);
    expect(shouldOfferSmallWins(Array(low - 1).fill(0))).toBe(false);
  });

  it('should accept only 24, 48 or 72 hours', () => {
    expect([24, 48, 72].every(isSmallWinsDuration)).toBe(true);
    expect(isSmallWinsDuration(12)).toBe(false);
    expect(isSmallWinsDuration('48')).toBe(true);
  });

  it('should be active only inside its window', () => {
    const now = new Date('2026-12-04T12:00:00Z');
    expect(smallWinsActive({ smallWinsUntil: '2026-12-05T00:00:00Z', now })).toBe(true);
    expect(smallWinsActive({ smallWinsUntil: '2026-12-04T11:00:00Z', now })).toBe(false);
    expect(smallWinsActive({ smallWinsUntil: null, now })).toBe(false);
    expect(smallWinsActive({ smallWinsUntil: 'x', now })).toBe(false);
  });

  it('should double easy task rewards while active, and only easy tasks', () => {
    const ctx = (difficulty: number) => ({
      source: 'task-completed' as const,
      dayKey: '2026-12-04',
      seed: 'k',
      facts: { difficulty },
    });
    expect(smallWinsModifier.applies(ctx(2))).toBe(true);
    expect(smallWinsModifier.applies(ctx(3))).toBe(false);
    expect(smallWinsModifier.applies({ ...ctx(1), source: 'focus-session' })).toBe(false);
    expect(smallWinsModifier.apply({ xp: 10, coins: 2, hp: 3, explanation: [] }, ctx(1))).toEqual({
      xp: 20,
      coins: 4,
      hp: 3,
      explanation: ['Vitórias pequenas: reforço em dobro'],
    });
    const now = new Date('2026-12-04T12:00:00Z');
    expect(
      activeModifiers({ deepFocusBonus: 0 }, { smallWinsUntil: '2026-12-05T00:00:00Z', now }).map(
        (m) => m.id,
      ),
    ).toEqual(['small-wins', 'anchor-combo', 'class-adventurer']);
  });
});
