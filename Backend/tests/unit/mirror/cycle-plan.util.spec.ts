import {
  combineCapacityFactor,
  cycleDayOn,
  cycleNumbers,
  isRecoveryDay,
  normalizeRecoveryWeekdays,
  normalizeWeekKinds,
  suggestedGoal,
  waveWeekKinds,
  weekGoal,
  weekIndexOf,
  weekRange,
  weekdayOf,
  type CyclePeriodSchedule,
} from '@src/mirror/rules/cycle-plan.util';

describe('plano de algumas semanas (itens 22, 23 e 28)', () => {
  it('as semanas contam do dia em que o plano começou, não da segunda-feira', () => {
    // 23/12/2026 é quarta-feira
    expect(weekIndexOf('2026-12-23', 4, '2026-12-22')).toBeNull();
    expect(weekIndexOf('2026-12-23', 4, '2026-12-29')).toBe(0);
    expect(weekIndexOf('2026-12-23', 4, '2026-12-30')).toBe(1);
    expect(weekIndexOf('2026-12-23', 4, '2027-01-19')).toBe(3);
    expect(weekIndexOf('2026-12-23', 4, '2027-01-20')).toBeNull();
    expect(weekRange('2026-12-23', 1)).toEqual({ from: '2026-12-30', to: '2027-01-05' });
  });

  it('a semana leve diminui a meta só pelos dias que cobre', () => {
    const light = (from: string, to: string) => ({ from, to, factor: 0.7 });
    expect(weekGoal(300, '2026-12-23', null)).toBe(300);
    expect(weekGoal(300, '2026-12-23', light('2026-12-23', '2026-12-29'))).toBe(210);
    // 2 dos 7 dias: 300 × (5 + 2 × 0,7) / 7 = 274, no múltiplo de 5 mais perto
    expect(weekGoal(300, '2026-12-23', light('2026-12-28', '2027-01-03'))).toBe(275);
    expect(weekGoal(300, '2026-12-23', light('2027-01-05', '2027-01-11'))).toBe(300);
  });

  it('semanas pesadas sobem 20%, leves caem para 70% e a semana leve por fadiga sempre vence a pesada', () => {
    const light = (from: string, to: string) => ({ from, to, factor: 0.7 });
    expect(weekGoal(300, '2026-12-23', null, 'heavy')).toBe(360);
    expect(weekGoal(300, '2026-12-23', null, 'light')).toBe(210);
    expect(weekGoal(300, '2026-12-23', light('2026-12-23', '2026-12-29'), 'heavy')).toBe(210);
    expect(weekGoal(2400, '2026-12-23', null, 'heavy')).toBe(2400);
    expect(weekGoal(30, '2026-12-23', null, 'light')).toBe(30);
  });

  it('ondas com deload, normalização e dias de recuperação deliberada funcionam juntos', () => {
    expect(waveWeekKinds(4)).toEqual(['medium', 'medium', 'heavy', 'light']);
    expect(waveWeekKinds(6)).toHaveLength(6);
    expect(waveWeekKinds(8).filter((k) => k === 'light')).toHaveLength(2);
    expect(normalizeWeekKinds(4, ['heavy'])).toEqual(['heavy', 'medium', 'medium', 'medium']);
    expect(normalizeRecoveryWeekdays([6, 0, 0, 3, 2, 9])).toEqual([0, 2, 3]);
    // 2026-12-27 é domingo (0); 2026-12-28 é segunda (1)
    expect(weekdayOf('2026-12-27')).toBe(0);

    const schedule: CyclePeriodSchedule = {
      from: '2026-12-23',
      weeks: 4,
      weekKinds: ['medium', 'heavy', 'heavy', 'light'],
      recoveryWeekdays: [0],
      recoveryDates: ['2026-12-30'],
      skipRecoveryDates: ['2027-01-03'],
      workType: 'writing',
    };
    expect(isRecoveryDay(schedule, '2026-12-27')).toBe(true); // domingo fixo
    expect(isRecoveryDay(schedule, '2026-12-30')).toBe(true); // marcado pontualmente
    expect(isRecoveryDay(schedule, '2027-01-03')).toBe(false); // domingo pulado pontualmente
    expect(cycleDayOn(schedule, '2026-12-24')).toMatchObject({
      week: 1,
      intensity: 'medium',
      recoveryDay: false,
      capacityFactor: 1,
      makerMinutes: 90,
      workType: 'writing',
    });
    expect(cycleDayOn(schedule, '2026-12-27')).toMatchObject({
      week: 1,
      intensity: 'medium',
      recoveryDay: true,
      capacityFactor: 0.5,
      makerMinutes: 60,
    });
    expect(cycleDayOn(schedule, '2026-12-31')).toMatchObject({
      week: 2,
      intensity: 'heavy',
      recoveryDay: false,
      capacityFactor: 1,
      makerMinutes: 120,
    });
    expect(cycleDayOn(schedule, '2027-01-14')).toMatchObject({
      week: 4,
      intensity: 'light',
      recoveryDay: false,
      capacityFactor: 0.7,
      makerMinutes: 60,
    });
    expect(cycleDayOn(schedule, '2027-01-20')).toBeNull();
  });

  it('combinação de capacidade nunca soma reduções e mantém o menor fator', () => {
    expect(combineCapacityFactor(1, 0.5)).toBe(0.5);
    expect(combineCapacityFactor(0.6, 0.7)).toBe(0.6);
    expect(combineCapacityFactor(0.6, 0.5)).toBe(0.5);
    expect(combineCapacityFactor(1.2, 0.7)).toBeCloseTo(0.84);
    expect(combineCapacityFactor(1, 1)).toBe(1);
  });

  it('a meta sugerida é o costume, e poucos dias de registro não a inflam', () => {
    expect(suggestedGoal(0, 28)).toBeNull();
    expect(suggestedGoal(1200, 28)).toBe(300);
    expect(suggestedGoal(600, 14)).toBe(300);
    // dois dias não viram "sete vezes isto por semana"
    expect(suggestedGoal(200, 2)).toBe(210);
    expect(suggestedGoal(10, 28)).toBe(30);
    expect(suggestedGoal(100_000, 28)).toBe(2400);
  });

  it('junta dias, horas, conclusões e a nota das sessões avaliadas', () => {
    const row = (day: string, minutes: number, quality: number | null) => ({
      day,
      minutes,
      quality,
      projectId: 'p',
    });
    expect(cycleNumbers([row('a', 50, 4), row('a', 25, null), row('b', 25, 5)], 3)).toEqual({
      activeDays: 2,
      minutes: 100,
      tasks: 3,
      quality: { average: 4.5, count: 2 },
    });
    expect(cycleNumbers([], 0).quality).toBeNull();
  });
});
