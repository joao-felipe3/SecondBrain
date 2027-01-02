import type { TaskRecord } from '../../../src/tasks/domain/task.types';
import { recentDays } from '../../../src/tasks/services/monitoring/utils/habit-metrics.utils';

const TODAY = '2027-01-10';
const at = (day: string) => new Date(`${day}T12:00:00.000Z`);
const occurrence = (day: string, extra: Partial<TaskRecord> = {}) =>
  ({
    id: day,
    parentRecurringId: 'serie',
    recurringRule: { frequency: 'daily', interval: 1 },
    recurringDate: at(day),
    deadline: at(day),
    isConcluded: false,
    ...extra,
  }) as unknown as TaskRecord;

describe('recentDays', () => {
  it('marca o feito, o pulado, o perdido e o de hoje', () => {
    const days = recentDays(
      [
        occurrence('2027-01-07', { isConcluded: true }),
        occurrence('2027-01-08', { isConcluded: true, recurringState: 'skipped' }),
        occurrence('2027-01-09'),
        occurrence(TODAY),
      ],
      TODAY,
    );
    expect(days).toEqual([
      { day: '2027-01-07', status: 'done' },
      { day: '2027-01-08', status: 'skipped' },
      { day: '2027-01-09', status: 'missed' },
      { day: TODAY, status: 'pending' },
    ]);
  });

  it('as datas que passaram em branco entram como perdidas', () => {
    const days = recentDays(
      [
        occurrence('2027-01-06', { isConcluded: true }),
        occurrence('2027-01-09', { isConcluded: true, recurringMissedBefore: 2 }),
      ],
      TODAY,
    );
    expect(days.map(({ status }) => status)).toEqual(['done', 'missed', 'missed', 'done']);
  });

  it('o que tem mais de quatro semanas fica de fora', () => {
    expect(recentDays([occurrence('2026-12-01', { isConcluded: true })], TODAY)).toEqual([]);
  });
});
