import {
  DEFAULT_REWARD_WEIGHTS,
  REWARD_TUNING,
  RULES_VERSION,
  isTrivialTask,
  levelForXp,
  levelProgress,
  rewardForFocus,
  rewardForTask,
  trivialFactor,
  xpForLevel,
} from '@src/gamification/rules/reward-rules.util';

// Os testes descrevem comportamento ("difícil rende mais que fácil"), não os números provisórios de REWARD_TUNING.

describe('reward rules', () => {
  it('should expose a positive rules version', () => {
    expect(RULES_VERSION).toBeGreaterThanOrEqual(1);
  });

  describe('rewardForTask', () => {
    const easy = { difficulty: 1, priority: 1, pomodorosPlanned: 1, pomodorosDid: 1 };
    const hard = { difficulty: 5, priority: 1, pomodorosPlanned: 1, pomodorosDid: 1 };

    it.each([
      ['harder pays more', easy, hard],
      ['more priority pays more', { ...easy, priority: 1 }, { ...easy, priority: 4 }],
      [
        'more real effort (pomodoros done) pays more',
        { ...easy, pomodorosPlanned: 4, pomodorosDid: 0 },
        { ...easy, pomodorosPlanned: 4, pomodorosDid: 4 },
      ],
      ['a key task pays more', { ...hard }, { ...hard, isKeyTask: true }],
    ])('%s', (_label, lower, higher) => {
      const a = rewardForTask(lower);
      const b = rewardForTask(higher);
      expect(b.xp).toBeGreaterThan(a.xp);
      expect(b.coins).toBeGreaterThanOrEqual(a.coins);
    });

    // A Taverna mostra o preço em trabalho com estes dois valores (Frontend/composables/utils/priceInWork.ts).
    it('should pay what the Tavern uses to show a price as work', () => {
      const medium = { difficulty: 2, priority: 2, pomodorosPlanned: 2, pomodorosDid: 2 };
      expect(rewardForTask(medium).coins).toBe(8);
      const focus = { kind: 'focus' as const, actualSeconds: 25 * 60, completed: true };
      expect(rewardForFocus(focus).coins).toBe(3);
    });

    it('should always give at least 1 XP and recover a little HP, never take it', () => {
      const reward = rewardForTask({});
      expect(reward.xp).toBeGreaterThanOrEqual(1);
      expect(reward.hp).toBe(REWARD_TUNING.hpRecoverPerTask);
      expect(reward.hp).toBeGreaterThan(0);
      expect(reward.explanation).toContain('Tarefa concluída');
    });

    it('should round up to 1 XP when the tuning would give zero', () => {
      const zero = { ...REWARD_TUNING, taskBaseXp: 0 };
      expect(rewardForTask({}, DEFAULT_REWARD_WEIGHTS, zero).xp).toBe(1);
    });

    it('should stop counting pomodoros past the cap', () => {
      const atCap = rewardForTask({ pomodorosDid: REWARD_TUNING.maxPomodorosCounted });
      const pastCap = rewardForTask({ pomodorosDid: REWARD_TUNING.maxPomodorosCounted + 10 });
      expect(pastCap.xp).toBe(atCap.xp);
    });

    it('should treat garbage numbers as zero instead of throwing', () => {
      const reward = rewardForTask({ difficulty: Number.NaN, priority: -7, pomodorosDid: Infinity });
      expect(Number.isFinite(reward.xp)).toBe(true);
      expect(reward.xp).toBeGreaterThanOrEqual(1);
    });

    it('should explain hard tasks, effort and key tasks', () => {
      const reward = rewardForTask({ difficulty: 4, pomodorosDid: 2, isKeyTask: true });
      expect(reward.explanation).toEqual(
        expect.arrayContaining([
          'Tarefa difícil',
          '2 pomodoro(s) de esforço',
          'Tarefa-chave do projeto',
        ]),
      );
    });

    it('should apply the effort and focus weights', () => {
      const base = { difficulty: 4, priority: 4, pomodorosDid: 4 };
      const normal = rewardForTask(base);
      expect(rewardForTask(base, { ...DEFAULT_REWARD_WEIGHTS, effort: 0 }).xp).toBeLessThan(normal.xp);
      expect(rewardForTask(base, { ...DEFAULT_REWARD_WEIGHTS, effort: 200 }).xp).toBeGreaterThan(
        normal.xp,
      );
      expect(rewardForTask(base, { ...DEFAULT_REWARD_WEIGHTS, focus: 0 }).xp).toBeLessThan(normal.xp);
    });
  });

  describe('trivial tasks (anti-gaming)', () => {
    it('should classify only easy, short tasks as trivial', () => {
      expect(isTrivialTask({ difficulty: 0, pomodorosPlanned: 1, pomodorosDid: 0 })).toBe(true);
      expect(isTrivialTask({ difficulty: 1, pomodorosPlanned: 1, pomodorosDid: 1 })).toBe(true);
      expect(isTrivialTask({ difficulty: 2, pomodorosPlanned: 1 })).toBe(false);
      expect(isTrivialTask({ difficulty: 0, pomodorosPlanned: 2 })).toBe(false);
      expect(isTrivialTask({ difficulty: 0, pomodorosDid: 2 })).toBe(false);
    });

    it('should pay the first trivials of the day in full and then decrease to a floor', () => {
      const free = REWARD_TUNING.trivialFreePerDay;
      for (let n = 0; n < free; n += 1) expect(trivialFactor(n)).toBe(1);
      expect(trivialFactor(free)).toBeLessThan(1);
      expect(trivialFactor(free + 1)).toBeLessThan(trivialFactor(free));
      expect(trivialFactor(500)).toBe(REWARD_TUNING.trivialFloor);
    });

    it('should give less XP to a trivial task after a burst of trivials', () => {
      const trivial = { difficulty: 0, pomodorosPlanned: 1 };
      const first = rewardForTask({ ...trivial, trivialsEarlierToday: 0 });
      const burst = rewardForTask({ ...trivial, trivialsEarlierToday: 10 });
      expect(burst.xp).toBeLessThan(first.xp);
      expect(burst.explanation).toContain('Muitas tarefas triviais hoje: retorno menor');
    });

    it('should not decay a deep task even after many trivials', () => {
      const deep = { difficulty: 4, pomodorosPlanned: 3, pomodorosDid: 3 };
      expect(rewardForTask({ ...deep, trivialsEarlierToday: 50 }).xp).toBe(rewardForTask(deep).xp);
    });
  });

  describe('rewardForFocus', () => {
    const focus = (over = {}) => ({
      kind: 'focus' as const,
      actualSeconds: 25 * 60,
      completed: true,
      ...over,
    });

    it('should pay nothing for breaks', () => {
      expect(rewardForFocus(focus({ kind: 'short-break' })).xp).toBe(0);
      expect(rewardForFocus(focus({ kind: 'long-break' })).coins).toBe(0);
    });

    it('should pay a longer complete focus more than a shorter one', () => {
      expect(rewardForFocus(focus({ actualSeconds: 50 * 60 })).xp).toBeGreaterThan(
        rewardForFocus(focus()).xp,
      );
    });

    it('should pay an interrupted focus less than a complete one, and nothing when too short', () => {
      const complete = rewardForFocus(focus());
      const interrupted = rewardForFocus(focus({ completed: false }));
      expect(interrupted.xp).toBeGreaterThan(0);
      expect(interrupted.xp).toBeLessThan(complete.xp);
      const tooShort = rewardForFocus(
        focus({ completed: false, actualSeconds: (REWARD_TUNING.focusMinMinutes - 1) * 60 }),
      );
      expect(tooShort).toEqual({ xp: 0, coins: 0, hp: 0, explanation: [] });
    });

    it('should recover HP only with a complete focus', () => {
      expect(rewardForFocus(focus()).hp).toBe(REWARD_TUNING.hpRecoverPerFocus);
      expect(rewardForFocus(focus({ completed: false })).hp).toBe(0);
    });

    it('should give a small fixed reward to the 2-minute sprint', () => {
      const sprint = rewardForFocus(focus({ kind: 'sprint', actualSeconds: 120 }));
      expect(sprint.xp).toBe(REWARD_TUNING.sprintXp);
      expect(sprint.explanation).toEqual(['Começou em 2 minutos']);
    });

    it('should scale with the focus weight', () => {
      expect(rewardForFocus(focus(), { effort: 100, focus: 0 }).xp).toBe(0);
      expect(rewardForFocus(focus(), { effort: 100, focus: 200 }).xp).toBeGreaterThan(
        rewardForFocus(focus()).xp,
      );
    });
  });

  describe('level curve', () => {
    it('should start at level 1 and need strictly more XP for each next level', () => {
      expect(xpForLevel(1)).toBe(0);
      expect(levelForXp(0)).toBe(1);
      let previousStep = 0;
      for (let level = 1; level < 30; level += 1) {
        const step = xpForLevel(level + 1) - xpForLevel(level);
        expect(step).toBeGreaterThan(previousStep);
        previousStep = step;
      }
    });

    it('should turn the level exactly at the threshold', () => {
      const threshold = xpForLevel(5);
      expect(levelForXp(threshold - 1)).toBe(4);
      expect(levelForXp(threshold)).toBe(5);
    });

    it('should report the progress inside the level', () => {
      const start = xpForLevel(3);
      const next = xpForLevel(4);
      const progress = levelProgress(start + 10);
      expect(progress).toEqual({
        level: 3,
        xpIntoLevel: 10,
        xpForNextLevel: next - start,
        xpToNext: next - start - 10,
      });
    });

    it('should treat negative or invalid XP as zero', () => {
      expect(levelForXp(-50)).toBe(1);
      expect(levelProgress(Number.NaN).xpIntoLevel).toBe(0);
    });
  });
});
