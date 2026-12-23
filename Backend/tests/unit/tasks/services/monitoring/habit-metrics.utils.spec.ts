import { toTaskRecord } from '@src/tasks/domain/task-record.mapper';
import { habitMetrics } from '@src/tasks/services/monitoring/utils/habit-metrics.utils';

const SERIES = '66b1f2c4d8f3a2e9c4f1a111';
const TODAY = '2027-01-10';
const rule = { frequency: 'daily', interval: 1 };
let seq = 0;

const template = () =>
  toTaskRecord({ _id: SERIES, name: 'Ler', recurringRule: rule, deadline: '2027-01-01' });
const occurrence = (day: string, state: string, extra: Record<string, unknown> = {}) =>
  toTaskRecord({
    _id: String(++seq).padStart(24, '0'),
    name: 'Ler',
    parentRecurringId: SERIES,
    isRecurringInstance: true,
    recurringRule: rule,
    recurringState: state,
    isConcluded: state !== 'pending',
    deadline: `${day}T15:00:00Z`,
    recurringDate: `${day}T15:00:00Z`,
    ...extra,
  });

describe('habitMetrics', () => {
  it('a ocorrência aberta no prazo e o modelo não zeram a sequência nem baixam a aderência', () => {
    const metrics = habitMetrics(
      [
        template(),
        occurrence('2027-01-10', 'pending'),
        occurrence('2027-01-09', 'completed'),
        occurrence('2027-01-08', 'completed'),
      ],
      TODAY,
    );
    expect(metrics).toMatchObject({
      currentStreak: 2,
      longestStreak: 2,
      aderencePercent: 100,
      completedCount: 2,
      missedCount: 0,
    });
  });

  it('pular não aumenta nem quebra a sequência', () => {
    const metrics = habitMetrics(
      [
        occurrence('2027-01-07', 'completed'),
        occurrence('2027-01-08', 'skipped'),
        occurrence('2027-01-09', 'completed'),
      ],
      TODAY,
    );
    expect(metrics).toMatchObject({ currentStreak: 2, skippedCount: 1, aderencePercent: 100 });
  });

  it('datas em branco e ocorrência vencida quebram a sequência', () => {
    const gap = habitMetrics(
      [
        occurrence('2027-01-04', 'completed'),
        occurrence('2027-01-09', 'completed', { recurringMissedBefore: 2 }),
      ],
      TODAY,
    );
    expect(gap).toMatchObject({
      currentStreak: 1,
      longestStreak: 1,
      missedCount: 2,
      aderencePercent: 50,
    });

    const overdue = habitMetrics(
      [occurrence('2027-01-08', 'completed'), occurrence('2027-01-09', 'pending')],
      TODAY,
    );
    expect(overdue).toMatchObject({ currentStreak: 0, longestStreak: 1, missedCount: 1 });
  });

  it('pausada ou adiada para a frente não conta como perdida', () => {
    const metrics = habitMetrics(
      [
        occurrence('2027-01-07', 'completed'),
        occurrence('2027-01-08', 'pending', { shelf: 'paused' }),
        occurrence('2027-01-09', 'pending', { deadline: '2027-01-12T15:00:00Z' }),
      ],
      TODAY,
    );
    expect(metrics).toMatchObject({ currentStreak: 1, missedCount: 0, aderencePercent: 100 });
  });
});
