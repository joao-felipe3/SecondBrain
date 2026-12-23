import {
  calculateNextRecurringDate,
  getRecurringStepDays,
  getAllowedDays,
  isAfterRecurringEnd,
  getRecurringEndDate,
  calculateFirstRecurringDate,
  planNextOccurrence,
  withSeriesDay,
} from '@src/tasks/services/workflow/utils/recurring-calculation.utils';
import { toDateKey } from '@src/tasks/services/workflow/utils/recurring.utils';

describe('recurring-calculation.utils', () => {
  describe('helper calculations', () => {
    it('should compute getRecurringStepDays for weekly, biweekly and other', () => {
      expect(getRecurringStepDays({ frequency: 'weekly', interval: 2 })).toBe(14);
      expect(getRecurringStepDays({ frequency: 'biweekly', interval: 1 })).toBe(14);
      expect(getRecurringStepDays({ frequency: 'daily', interval: 3 })).toBe(3);
    });

    it('should return allowedDays or null', () => {
      expect(getAllowedDays({ frequency: 'weekly', interval: 1, daysOfWeek: [1, 2] })).toEqual([1, 2]);
      expect(getAllowedDays({ frequency: 'weekly', interval: 1, daysOfWeek: [] })).toBeNull();
      expect(getAllowedDays({ frequency: 'weekly', interval: 1 })).toBeNull();
    });

    it('should determine isAfterRecurringEnd and getRecurringEndDate', () => {
      const end = new Date('2026-06-01T00:00:00Z');
      expect(isAfterRecurringEnd(new Date('2026-06-02T00:00:00Z'), end)).toBe(true);
      expect(isAfterRecurringEnd(new Date('2026-05-31T00:00:00Z'), end)).toBe(false);
      expect(isAfterRecurringEnd(new Date('2026-06-02T00:00:00Z'), undefined)).toBe(false);

      expect(getRecurringEndDate({ frequency: 'daily', interval: 1, endDate: end })).toEqual(end);
      expect(getRecurringEndDate({ frequency: 'daily', interval: 1 })).toBeUndefined();
    });
  });

  describe('calculateNextRecurringDate', () => {
    it('should return null if base date is already after endDate', () => {
      const ref = new Date('2026-06-05T00:00:00Z');
      const rule = {
        frequency: 'daily',
        interval: 1,
        endDate: new Date('2026-06-01T00:00:00Z'),
      };
      expect(calculateNextRecurringDate(ref, rule)).toBeNull();
    });

    it('should calculate next date for daily stepped recurrence', () => {
      const ref = new Date('2026-01-01T10:00:00Z');
      const rule = { frequency: 'daily', interval: 2 };
      const next = calculateNextRecurringDate(ref, rule);
      expect(next).toBeDefined();
      expect(toDateKey(next!)).toBe('2026-01-03');
    });

    it('should calculate next date for monthly recurrence', () => {
      const ref = new Date(Date.UTC(2026, 0, 15, 10, 0, 0));
      const rule = { frequency: 'monthly', interval: 1 };
      const next = calculateNextRecurringDate(ref, rule);
      expect(next).toBeDefined();
      expect(next!.getUTCMonth()).toBe(1); // February
    });

    it('should return null for monthly recurrence if candidate exceeds endDate', () => {
      const ref = new Date('2026-01-15T00:00:00Z');
      const rule = {
        frequency: 'monthly',
        interval: 2,
        endDate: new Date('2026-02-01T00:00:00Z'),
      };
      expect(calculateNextRecurringDate(ref, rule)).toBeNull();
    });

    it('should skip excluded dates in monthly recurrence and pick subsequent', () => {
      const ref = new Date(Date.UTC(2026, 0, 15, 10, 0, 0));
      const rule = {
        frequency: 'monthly',
        interval: 1,
        exceptions: [new Date('2026-02-15')],
      };
      const next = calculateNextRecurringDate(ref, rule);
      expect(next).toBeDefined();
      expect(next!.getUTCMonth()).toBe(2); // March
    });

    it('should obey allowed daysOfWeek in stepped recurrence', () => {
      // 2026-01-01 is Thursday (day 4)
      const ref = new Date('2026-01-01T00:00:00Z');
      const rule = {
        frequency: 'daily',
        interval: 1,
        daysOfWeek: [1], // Monday only
      };
      const next = calculateNextRecurringDate(ref, rule);
      expect(next).toBeDefined();
      expect(next!.getUTCDay()).toBe(1); // Monday
    });

    it('should return null if stepped recurrence cannot find date within 365 days before endDate', () => {
      const ref = new Date('2026-01-01T00:00:00Z');
      const rule = {
        frequency: 'daily',
        interval: 1,
        endDate: new Date('2026-01-02T00:00:00Z'),
        daysOfWeek: [6], // sábado, um dia depois da data final (sexta, 02/01)
      };
      expect(calculateNextRecurringDate(ref, rule)).toBeNull();
    });
  });

  describe('regras de repetição', () => {
    const run = (rule: any, start: string, times: number) => {
      const days: string[] = [];
      let date: Date | null = new Date(`${start}T15:00:00Z`);
      for (let i = 0; i < times && date; i++) {
        date = calculateNextRecurringDate(date, rule);
        if (date) days.push(toDateKey(date));
      }
      return days;
    };

    it('semanal com vários dias passa por todos eles, e só então pula a semana', () => {
      const days = [1, 3, 5];
      expect(run({ frequency: 'weekly', interval: 1, daysOfWeek: days }, '2027-01-04', 4)).toEqual([
        '2027-01-06',
        '2027-01-08',
        '2027-01-11',
        '2027-01-13',
      ]);
      expect(run({ frequency: 'biweekly', interval: 1, daysOfWeek: [1, 3] }, '2027-01-04', 3)).toEqual([
        '2027-01-06',
        '2027-01-18',
        '2027-01-20',
      ]);
      // o domingo fecha a semana (seg–dom)
      expect(run({ frequency: 'weekly', interval: 2, daysOfWeek: [0, 1] }, '2027-01-04', 2)).toEqual([
        '2027-01-10',
        '2027-01-18',
      ]);
    });

    it('dias úteis pula o fim de semana', () => {
      expect(run({ frequency: 'weekdays', interval: 1 }, '2027-01-07', 3)).toEqual([
        '2027-01-08',
        '2027-01-11',
        '2027-01-12',
      ]);
    });

    it('mensal no dia 31 cai no último dia do mês curto e volta ao 31', () => {
      const rule = withSeriesDay(
        { frequency: 'monthly', interval: 1 },
        new Date('2027-01-31T15:00:00Z'),
      );
      expect(rule.dayOfMonth).toBe(31);
      expect(run(rule, '2027-01-31', 3)).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
    });

    it('o dia da data final ainda vale', () => {
      const rule = { frequency: 'daily', interval: 1, endDate: new Date('2027-01-06') };
      expect(run(rule, '2027-01-04', 9)).toEqual(['2027-01-05', '2027-01-06']);
    });

    it('exceção em texto é respeitada e não muda o dia da semana da série', () => {
      const daily = { frequency: 'daily', interval: 1, exceptions: ['2027-01-05'] };
      expect(run(daily, '2027-01-04', 1)).toEqual(['2027-01-06']);
      const weekly = { frequency: 'weekly', interval: 1, exceptions: ['2027-01-11'] };
      expect(run(weekly, '2027-01-04', 2)).toEqual(['2027-01-18', '2027-01-25']);
    });
  });

  describe('planNextOccurrence', () => {
    const daily = { frequency: 'daily', interval: 1 };
    const at = (day: string) => new Date(`${day}T15:00:00Z`);
    const plan = (scheduled: string, options: any, rule: any = daily) => {
      const next = planNextOccurrence(at(scheduled), rule, options);
      return next && [toDateKey(next.date), next.missed];
    };

    it('em dia: a data seguinte, sem perdas', () => {
      expect(plan('2027-01-04', { todayKey: '2027-01-04' })).toEqual(['2027-01-05', 0]);
    });

    it('atrasada: a próxima é de hoje em diante e conta as datas em branco', () => {
      expect(plan('2027-01-04', { todayKey: '2027-01-10' })).toEqual(['2027-01-10', 5]);
    });

    it('adiada: a próxima vem depois da nova data, sem contar perda e sem deslocar a série', () => {
      expect(plan('2027-01-04', { todayKey: '2027-01-04', movedTo: at('2027-01-07') })).toEqual([
        '2027-01-08',
        0,
      ]);
      const weekly = { frequency: 'weekly', interval: 1 };
      expect(plan('2027-01-04', { todayKey: '2027-01-04', movedTo: at('2027-01-06') }, weekly)).toEqual([
        '2027-01-11',
        0,
      ]);
    });

    it('regra terminada: nenhuma', () => {
      const ended = { ...daily, endDate: at('2027-01-05') };
      expect(plan('2027-01-04', { todayKey: '2027-01-10' }, ended)).toBeNull();
    });
  });

  describe('calculateFirstRecurringDate', () => {
    it('should return null if startDate is after endDate', () => {
      const start = new Date('2026-06-10T00:00:00Z');
      const rule = {
        frequency: 'daily',
        interval: 1,
        endDate: new Date('2026-06-01T00:00:00Z'),
      };
      expect(calculateFirstRecurringDate(start, rule)).toBeNull();
    });

    it('should return base if first monthly recurring date is not excluded', () => {
      const start = new Date(Date.UTC(2026, 2, 10, 10, 0, 0));
      const rule = { frequency: 'monthly', interval: 1 };
      const first = calculateFirstRecurringDate(start, rule);
      expect(first).toBeDefined();
      expect(toDateKey(first!)).toBe('2026-03-10');
    });

    it('should calculate next if first monthly date is excluded', () => {
      const start = new Date(Date.UTC(2026, 2, 10, 10, 0, 0));
      const rule = {
        frequency: 'monthly',
        interval: 1,
        exceptions: [new Date('2026-03-10')],
      };
      const first = calculateFirstRecurringDate(start, rule);
      expect(first).toBeDefined();
      expect(toDateKey(first!)).toBe('2026-04-10');
    });

    it('should find first allowed recurring date with daysOfWeek restriction', () => {
      // 2026-01-01 is Thursday
      const start = new Date('2026-01-01T00:00:00Z');
      const rule = {
        frequency: 'daily',
        interval: 1,
        daysOfWeek: [6], // Saturday
      };
      const first = calculateFirstRecurringDate(start, rule);
      expect(first).toBeDefined();
      expect(first!.getUTCDay()).toBe(6);
    });
  });
});
