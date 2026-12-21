import {
  DEEP_FOCUS_TUNING,
  VARIABLE_REWARD_TIERS_TUNING,
  deepFocusModifier,
  isActiveTier,
  isDeepWork,
  noiseStatus,
  seededUnit,
  variableRewardModifier,
  weekStart,
} from '@src/gamification/rules/bonus-rules.util';
import { REWARD_TUNING } from '@src/gamification/rules/reward-rules.util';
import { activeModifiers } from '@src/gamification/rules/active-modifiers';

const reward = () => ({ xp: 40, coins: 8, hp: 3, explanation: ['Tarefa concluída'] });
const ctx = (seed: string, over: Record<string, unknown> = {}) => ({
  source: 'task-completed' as const,
  dayKey: '2026-12-04',
  seed,
  ...over,
});

describe('seededUnit', () => {
  it('should be deterministic and stay in [0, 1)', () => {
    expect(seededUnit('task.completed:abc')).toBe(seededUnit('task.completed:abc'));
    expect(seededUnit('a')).not.toBe(seededUnit('b'));
    for (let i = 0; i < 500; i += 1) {
      const u = seededUnit(`k${i}`);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
    }
  });
});

describe('variable reward (items 11 and 18)', () => {
  it('should know only the three active tiers', () => {
    expect(['light', 'medium', 'high'].every(isActiveTier)).toBe(true);
    expect(isActiveTier('off')).toBe(false);
    expect(isActiveTier('jackpot')).toBe(false);
    expect(isActiveTier(undefined)).toBe(false);
  });

  it.each(['light', 'medium', 'high'] as const)(
    'should hit about the tier chance over many completions (%s)',
    (tier) => {
      const modifier = variableRewardModifier(tier);
      const runs = 4000;
      let hits = 0;
      for (let i = 0; i < runs; i += 1) {
        if (modifier.apply(reward(), ctx(`task.completed:${i}`)).xp > 40) hits += 1;
      }
      expect(hits / runs).toBeGreaterThan(VARIABLE_REWARD_TIERS_TUNING[tier].chance - 0.03);
      expect(hits / runs).toBeLessThan(VARIABLE_REWARD_TIERS_TUNING[tier].chance + 0.03);
    },
  );

  it('should add the tier bonus and say it came from the draw', () => {
    const modifier = variableRewardModifier('high');
    const seed = Array.from({ length: 200 }, (_, i) => `s${i}`).find(
      (s) => modifier.apply(reward(), ctx(s)).xp > 40,
    )!;
    const boosted = modifier.apply(reward(), ctx(seed));
    expect(boosted.xp).toBe(80);
    expect(boosted.coins).toBe(16);
    expect(boosted.hp).toBe(3);
    expect(boosted.explanation).toEqual(['Tarefa concluída', 'Bônus surpresa (faixa alta): +40 XP']);
    // mesma semente, mesmo resultado (o rebuild não muda nada)
    expect(modifier.apply(reward(), ctx(seed))).toEqual(boosted);
  });

  it('should give at least +1 XP even on a tiny reward', () => {
    const modifier = variableRewardModifier('light');
    const seed = Array.from({ length: 400 }, (_, i) => `t${i}`).find(
      (s) => modifier.apply(reward(), ctx(s)).xp > 40,
    )!;
    expect(modifier.apply({ xp: 1, coins: 0, hp: 0, explanation: [] }, ctx(seed)).xp).toBe(2);
  });

  it('should only draw on task completions', () => {
    const modifier = variableRewardModifier('high');
    expect(modifier.applies(ctx('x'))).toBe(true);
    expect(modifier.applies(ctx('x', { source: 'focus-session' }))).toBe(false);
    expect(modifier.applies(ctx('x', { source: 'hp-change' }))).toBe(false);
    expect(modifier.id).toBe('variable-reward:high');
  });
});

describe('deep focus multiplier (item 25)', () => {
  it('should recognise deep work: enough pomodoros on a task, or a long complete focus', () => {
    const min = DEEP_FOCUS_TUNING.minPomodorosOnTask;
    expect(isDeepWork('task-completed', { pomodorosDid: min })).toBe(true);
    expect(isDeepWork('task-completed', { pomodorosDid: min - 1 })).toBe(false);
    const long = DEEP_FOCUS_TUNING.minFocusMinutes * 60;
    expect(isDeepWork('focus-session', { kind: 'focus', completed: true, actualSeconds: long })).toBe(
      true,
    );
    expect(
      isDeepWork('focus-session', { kind: 'focus', completed: true, actualSeconds: long - 1 }),
    ).toBe(false);
    expect(isDeepWork('focus-session', { kind: 'focus', completed: false, actualSeconds: long })).toBe(
      false,
    );
    expect(isDeepWork('focus-session', { kind: 'sprint', completed: true, actualSeconds: long })).toBe(
      false,
    );
    expect(isDeepWork('check-in', { pomodorosDid: 9 })).toBe(false);
    expect(isDeepWork('task-completed', undefined)).toBe(false);
  });

  it('should boost XP and coins by the configured percent and explain it', () => {
    const modifier = deepFocusModifier(50);
    const deep = ctx('k', { facts: { pomodorosDid: 4 } });
    expect(modifier.applies(deep)).toBe(true);
    expect(modifier.apply(reward(), deep)).toEqual({
      xp: 60,
      coins: 12,
      hp: 3,
      explanation: ['Tarefa concluída', 'Foco profundo: +50%'],
    });
  });

  it('should be off at 0% and cap at 200%', () => {
    expect(deepFocusModifier(0).applies(ctx('k', { facts: { pomodorosDid: 9 } }))).toBe(false);
    expect(deepFocusModifier(900).apply(reward(), ctx('k')).xp).toBe(120);
  });

  it('should make one deep task worth more than several trivial ones of the same effort', () => {
    // 4 triviais de 1 pomodoro x 1 profunda de 4 pomodoros (difícil): a profunda rende mais
    const modifier = deepFocusModifier(50);
    expect(modifier.apply(reward(), ctx('d', { facts: { pomodorosDid: 4 } })).xp).toBeGreaterThan(
      reward().xp,
    );
  });
});

describe('noise warning (item 24)', () => {
  it('should warn only after the trivials paid in full', () => {
    const free = REWARD_TUNING.trivialFreePerDay;
    expect(noiseStatus(free)).toEqual({ trivialsToday: free, warning: false });
    expect(noiseStatus(free + 1)).toEqual({ trivialsToday: free + 1, warning: true });
    expect(noiseStatus(Number.NaN)).toEqual({ trivialsToday: 0, warning: false });
  });
});

describe('weekStart', () => {
  it.each([
    ['2026-12-07', '2026-12-07'], // segunda
    ['2026-12-09', '2026-12-07'], // quarta
    ['2026-12-13', '2026-12-07'], // domingo
    ['2027-01-01', '2026-12-28'], // virada de ano
  ])('%s → %s', (day, monday) => {
    expect(weekStart(day)).toBe(monday);
  });
});

describe('activeModifiers order', () => {
  it('should apply merit first, then luck, then gentle mode', () => {
    expect(
      activeModifiers({ deepFocusBonus: 50, variableRewardsTier: 'medium', gentleMode: true }).map(
        (m) => m.id,
      ),
    ).toEqual(['deep-focus', 'anchor-combo', 'class-adventurer', 'variable-reward:medium', 'gentle']);
    expect(activeModifiers({ variableRewardsTier: 'off', deepFocusBonus: 0 }).map((m) => m.id)).toEqual([
      'anchor-combo',
      'class-adventurer',
    ]);
    expect(activeModifiers({}).map((m) => m.id)).toEqual([
      'deep-focus',
      'anchor-combo',
      'class-adventurer',
    ]);
  });
});
