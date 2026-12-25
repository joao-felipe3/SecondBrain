import {
  MAX_SETTLE_DAYS,
  dayPenalty,
  daysToSettle,
  graceDays,
  lastActionUntil,
} from '@src/gamification/rules/hp-rules.util';
import { AbsentDays } from '@src/shared/absence/absence.util';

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
    const late = dayPenalty(facts({ openDeadlineDays: ['2026-12-07', '2026-12-07'] }), GRACE, LOSS);
    expect(late).toEqual({
      hp: -5,
      explanation: ['2 tarefas vencidas passaram do período de graça'],
    });
    expect(dayPenalty(facts({ openDeadlineDays: ['2026-12-07'] }), GRACE, LOSS)?.explanation).toEqual([
      'Uma tarefa vencida passou do período de graça',
    ]);
  });

  it('cobra cada tarefa vencida uma vez só: nos dias seguintes o mesmo atraso não pesa', () => {
    const charged = [8, 9, 10, 11, 12, 30].filter((day) =>
      dayPenalty(
        facts({
          day: `2026-12-${String(day).padStart(2, '0')}`,
          lastActionDay: `2026-12-${String(day).padStart(2, '0')}`,
          openDeadlineDays: ['2026-12-07'],
        }),
        GRACE,
        LOSS,
      ),
    );
    expect(charged).toEqual([10]);
  });

  it('dia de ausência não perde nem gasta a graça, e o prazo dentro dela vale na volta', () => {
    const away = new AbsentDays([{ from: '2026-12-05', to: '2026-12-08' }]);
    const lossOn = (day: string, over: object) =>
      dayPenalty(facts({ day, lastActionDay: day, ...over }), GRACE, LOSS, away)?.hp ?? 0;
    // parada desde o dia 4: a graça são os dias 9 e 10
    const idle = { lastActionDay: '2026-12-04' };
    expect(lossOn('2026-12-08', idle)).toBe(0);
    expect(lossOn('2026-12-10', idle)).toBe(0);
    expect(lossOn('2026-12-11', idle)).toBe(-5);
    // vencia no dia 6: passa a valer no dia 9
    const late = { openDeadlineDays: ['2026-12-06'] };
    expect(lossOn('2026-12-11', late)).toBe(0);
    expect(lossOn('2026-12-12', late)).toBe(-5);
  });

  it('should charge one loss per day even with both reasons', () => {
    const both = dayPenalty(
      facts({ lastActionDay: '2026-12-01', openDeadlineDays: ['2026-12-07'] }),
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
