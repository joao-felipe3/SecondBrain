import {
  DURABILITY_TUNING,
  dayValue,
  durabilityOn,
  durabilityPenaltyModifier,
  foodDayValue,
  idleOrderDays,
  isDeepMission,
  maintenanceStatus,
  pillarValue,
} from '@src/gamification/rules/durability-rules.util';
import {
  PENALTY_FLOOR,
  applyModifiers,
  type ModifierContext,
  type RewardModifier,
} from '@src/gamification/rules/reward-modifiers';

describe('durability rules & penalty pipeline', () => {
  it('takes the max value per day for the same pillar (Q22)', () => {
    expect(dayValue([])).toBeNull();
    expect(dayValue([{ value: 60 }, { value: 80 }, { value: 30 }])).toBe(80);
  });

  it('starts at 70 until 3 days have data, ignoring empty days (Q18)', () => {
    const signals = [
      { day: '2026-12-08', value: 30 },
      { day: '2026-12-09', value: 30 },
    ];
    expect(pillarValue(signals, '2026-12-09')).toEqual({
      value: DURABILITY_TUNING.initialValue,
      calibrating: true,
      daysWithData: 2,
    });

    const threeDays = [{ day: '2026-12-05', value: 30 }, ...signals];
    expect(pillarValue(threeDays, '2026-12-09')).toEqual({
      value: 30,
      calibrating: false,
      daysWithData: 3,
    });
  });

  it('ignores signals before forgivenFrom when enabled (Q20)', () => {
    const signals = [
      { day: '2026-12-05', value: 20 },
      { day: '2026-12-06', value: 20 },
      { day: '2026-12-07', value: 20 },
      { day: '2026-12-08', value: 90 },
    ];
    expect(pillarValue(signals, '2026-12-09', '2026-12-08')).toEqual({
      value: 70,
      calibrating: true,
      daysWithData: 1,
    });
  });

  it('computes durability average across the 3 pillars and flags damaged below 40', () => {
    const lowSignals = [
      { pillar: 'sleep' as const, day: '2026-12-07', value: 30 },
      { pillar: 'sleep' as const, day: '2026-12-08', value: 30 },
      { pillar: 'sleep' as const, day: '2026-12-09', value: 30 },
      { pillar: 'food' as const, day: '2026-12-07', value: 30 },
      { pillar: 'food' as const, day: '2026-12-08', value: 30 },
      { pillar: 'food' as const, day: '2026-12-09', value: 30 },
      { pillar: 'order' as const, day: '2026-12-07', value: 30 },
      { pillar: 'order' as const, day: '2026-12-08', value: 30 },
      { pillar: 'order' as const, day: '2026-12-09', value: 30 },
    ];
    const snap = durabilityOn(lowSignals, '2026-12-09');
    expect(snap.value).toBe(30);
    expect(snap.damaged).toBe(true);
  });

  it('nota de Alimentação é a média das refeições respondidas', () => {
    expect(foodDayValue({ ate: 0, skipped: 0 })).toBeNull();
    expect(foodDayValue({ ate: 2, skipped: 0 })).toBe(100);
    expect(foodDayValue({ ate: 0, skipped: 2 })).toBe(30);
    expect(foodDayValue({ ate: 1, skipped: 1 })).toBe(65);
    expect(foodDayValue({ ate: 2, skipped: 1 })).toBe(77);
  });

  it('a Ordem cai no dia sem Upkeep nenhum; Upkeep de outro pilar e dia de ausência não contam', () => {
    const signals = [
      { pillar: 'order' as const, day: '2026-12-03', value: 80, source: 'upkeep' as const },
      { pillar: 'food' as const, day: '2026-12-05', value: 80, source: 'upkeep' as const },
      { pillar: 'sleep' as const, day: '2026-12-06', value: 85, source: 'manual' as const },
    ];
    const idle = idleOrderDays(signals, '2026-12-03', '2026-12-08', (day) => day === '2026-12-07');
    expect(idle.map((s) => s.day)).toEqual(['2026-12-04', '2026-12-06', '2026-12-08']);
    expect(durabilityOn([...signals, ...idle], '2026-12-08').pillars.order.value).toBe(43);
  });

  it('dia sem Upkeep não prova que houve dado: sem nenhum registro, nada de dívida', () => {
    const idle = idleOrderDays([], '2026-12-03', '2026-12-09');
    expect(maintenanceStatus(idle, '2026-12-09')).toMatchObject({ debt: false, noDataDays: 3 });
  });

  it('identifies deep missions by difficulty or planned pomodoros, never Upkeep (Q29)', () => {
    expect(isDeepMission({ taskKind: 'quest', difficulty: 3, pomodorosPlanned: 1 })).toBe(true);
    expect(isDeepMission({ taskKind: 'quest', difficulty: 1, pomodorosPlanned: 3 })).toBe(true);
    expect(isDeepMission({ taskKind: 'quest', difficulty: 2, pomodorosPlanned: 2 })).toBe(false);
    expect(isDeepMission({ taskKind: 'upkeep', difficulty: 5, pomodorosPlanned: 5 })).toBe(false);
  });

  it('applies durability penalty only to XP on deep missions or maker sessions', () => {
    const mod = durabilityPenaltyModifier();
    const base = { xp: 100, coins: 20, hp: 3, explanation: [] };

    const deepCtx: ModifierContext = {
      source: 'task-completed',
      dayKey: '2026-12-09',
      seed: 'k1',
      facts: { taskKind: 'quest', difficulty: 4, pomodorosPlanned: 1 },
    };
    const resDeep = applyModifiers(base, deepCtx, [mod]);
    expect(resDeep.reward.xp).toBe(50);
    expect(resDeep.reward.coins).toBe(20);
    expect(resDeep.reward.hp).toBe(3);
    expect(resDeep.applied).toEqual(['durability']);

    const easyCtx: ModifierContext = {
      source: 'task-completed',
      dayKey: '2026-12-09',
      seed: 'k2',
      facts: { taskKind: 'quest', difficulty: 1, pomodorosPlanned: 1 },
    };
    expect(applyModifiers(base, easyCtx, [mod]).reward.xp).toBe(100);

    const makerCtx: ModifierContext = {
      source: 'focus-session',
      dayKey: '2026-12-09',
      seed: 'k3',
      facts: { kind: 'maker', completed: true, actualSeconds: 3600 },
    };
    expect(applyModifiers(base, makerCtx, [mod]).reward.xp).toBe(50);
  });

  it('pipeline applies only the worst penalty with floor 0.5 and composes with a 2x bonus (Q6, Q23)', () => {
    const combo2x: RewardModifier = {
      id: 'combo-x2',
      applies: () => true,
      apply: (r) => ({
        ...r,
        xp: r.xp * 2,
        coins: r.coins * 2,
        explanation: [...r.explanation, 'Combo X2'],
      }),
    };
    const harshPenalty: RewardModifier = {
      id: 'harsh',
      penaltyFactor: () => 0.3,
      applies: () => true,
      apply: (r, ctx) => ({
        ...r,
        xp: Math.round(r.xp * Number(ctx.facts?.penaltyFactor ?? 0.3)),
        explanation: [...r.explanation, 'Penalidade 0.3 limitada ao piso'],
      }),
    };
    const mildPenalty: RewardModifier = {
      id: 'mild',
      penaltyFactor: () => 0.6,
      applies: () => true,
      apply: (r, ctx) => ({
        ...r,
        xp: Math.round(r.xp * Number(ctx.facts?.penaltyFactor ?? 0.6)),
        explanation: [...r.explanation, 'Penalidade 0.6'],
      }),
    };

    const ctx: ModifierContext = { source: 'task-completed', dayKey: '2026-12-09', seed: 'k4' };
    const result = applyModifiers({ xp: 100, coins: 20, hp: 0, explanation: [] }, ctx, [
      harshPenalty,
      combo2x,
      mildPenalty,
    ]);

    expect(PENALTY_FLOOR).toBe(0.5);
    expect(result.reward.xp).toBe(100); // 100 * 2 * 0.5 = 100
    expect(result.reward.coins).toBe(40);
    expect(result.applied).toEqual(['combo-x2', 'harsh']);
  });

  it('triggers maintenance debt after 3 consecutive damaged days with real data, or no-data reminder (Q24)', () => {
    expect(maintenanceStatus([], '2026-12-09')).toEqual({
      debt: false,
      weakestPillars: [],
      noDataDays: 3,
    });

    const days = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'];
    const badSignals = days.flatMap((day) => [
      { pillar: 'sleep' as const, day, value: 30 },
      { pillar: 'food' as const, day, value: 30 },
      { pillar: 'order' as const, day, value: 50 },
    ]);
    const debt = maintenanceStatus(badSignals, '2026-12-09');
    expect(debt.debt).toBe(true);
    expect(debt.noDataDays).toBeNull();
    expect(debt.weakestPillars).toEqual(['sleep', 'food']);
  });
});
