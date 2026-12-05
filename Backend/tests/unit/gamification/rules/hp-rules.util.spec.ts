import {
  MAX_SETTLE_DAYS,
  dayPenalty,
  daysToSettle,
  graceDays,
  lastActionUntil,
} from '@src/gamification/rules/hp-rules.util';

const facts = (over: Partial<Parameters<typeof dayPenalty>[0]> = {}) => ({
  day: '2026-12-10',
  lastActionDay: '2026-12-10',
  startedDay: '2026-12-01',
  openDeadlineDays: [] as string[],
  ...over,
});

describe('graceDays', () => {
  it.each([
    [0, 0],
    [12, 1],
    [24, 1],
    [25, 2],
    [48, 2],
    [168, 7],
    [Number.NaN, 0],
  ])('%s h → %s day(s)', (hours, days) => {
    expect(graceDays(hours)).toBe(days);
  });
});

describe('daysToSettle', () => {
  it('should list the closed days after the last settled one, oldest first', () => {
    expect(daysToSettle('2026-12-07', '2026-12-10')).toEqual(['2026-12-08', '2026-12-09']);
  });

  it('should be empty when yesterday was already settled', () => {
    expect(daysToSettle('2026-12-09', '2026-12-10')).toEqual([]);
    expect(daysToSettle('2026-12-12', '2026-12-10')).toEqual([]);
  });

  it('should look back at most MAX_SETTLE_DAYS days', () => {
    const days = daysToSettle('2026-01-01', '2026-12-10');
    expect(days).toHaveLength(MAX_SETTLE_DAYS);
    expect(days.at(-1)).toBe('2026-12-09');
  });
});

describe('dayPenalty', () => {
  const GRACE = 48;
  const LOSS = 5;

  it('should not punish a day with action', () => {
    expect(dayPenalty(facts(), GRACE, LOSS)).toBeNull();
  });

  it('should forgive idle days inside the grace period and punish the first one after it', () => {
    expect(dayPenalty(facts({ lastActionDay: '2026-12-08' }), GRACE, LOSS)).toBeNull(); // 2 dias
    const late = dayPenalty(facts({ lastActionDay: '2026-12-07' }), GRACE, LOSS); // 3 dias
    expect(late).toEqual({ hp: -5, explanation: ['Dia sem nenhuma ação depois do período de graça'] });
  });

  it('should count from the game start when there was never an action', () => {
    expect(dayPenalty(facts({ lastActionDay: null, startedDay: '2026-12-09' }), GRACE, LOSS)).toBeNull();
    expect(dayPenalty(facts({ lastActionDay: null, startedDay: '2026-12-01' }), GRACE, LOSS)?.hp).toBe(
      -5,
    );
  });

  it('should punish an open task late beyond the grace period, even on an active day', () => {
    expect(dayPenalty(facts({ openDeadlineDays: ['2026-12-08'] }), GRACE, LOSS)).toBeNull();
    const late = dayPenalty(facts({ openDeadlineDays: ['2026-12-07', '2026-12-01'] }), GRACE, LOSS);
    expect(late).toEqual({
      hp: -5,
      explanation: ['2 tarefas vencidas há mais que o período de graça'],
    });
    expect(dayPenalty(facts({ openDeadlineDays: ['2026-12-07'] }), GRACE, LOSS)?.explanation).toEqual([
      'Uma tarefa vencida há mais que o período de graça',
    ]);
  });

  it('should charge one loss per day even with both reasons', () => {
    const both = dayPenalty(
      facts({ lastActionDay: '2026-12-01', openDeadlineDays: ['2026-12-01'] }),
      GRACE,
      LOSS,
    );
    expect(both?.hp).toBe(-5);
    expect(both?.explanation).toHaveLength(2);
  });

  it('should not punish with zero loss', () => {
    expect(dayPenalty(facts({ lastActionDay: '2026-11-01' }), GRACE, 0)).toBeNull();
  });

  it('should treat a zero grace as "the next day already counts"', () => {
    expect(dayPenalty(facts({ lastActionDay: '2026-12-09' }), 0, LOSS)?.hp).toBe(-5);
  });
});

describe('lastActionUntil', () => {
  const days = ['2026-12-01', '2026-12-05', '2026-12-09'];
  it('should find the most recent action up to the day', () => {
    expect(lastActionUntil(days, '2026-12-06')).toBe('2026-12-05');
    expect(lastActionUntil(days, '2026-12-05')).toBe('2026-12-05');
    expect(lastActionUntil(days, '2026-11-30')).toBeNull();
    expect(lastActionUntil(days, '2026-12-31')).toBe('2026-12-09');
  });
});
