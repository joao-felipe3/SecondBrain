import { computeEmaCorrelations } from '../../../src/monitoring/rules/ema-correlation.util';

describe('ema-correlation.util (Fatia 4)', () => {
  it('não gera conclusões com menos de 5 amostras (sufficientSample: false)', () => {
    const summary = computeEmaCorrelations({
      checkins: [
        {
          answers: { energy: 5, anxiety: 1 },
          dayKey: '2026-12-10',
          dayPart: 'morning',
          occurredAt: '2026-12-10T09:00:00Z',
        },
        {
          answers: { energy: 2, anxiety: 4 },
          dayKey: '2026-12-11',
          dayPart: 'afternoon',
          occurredAt: '2026-12-11T15:00:00Z',
        },
      ],
      sessions: [
        { kind: 'focus', completed: true, actualSeconds: 1500, endedAt: '2026-12-10T09:30:00Z' },
      ],
      signals: [],
    });

    expect(summary.sampleCount).toBe(2);
    expect(summary.minSamplesRequired).toBe(5);
    expect(summary.sufficientSample).toBe(false);
    expect(summary.insights).toEqual([]);
  });

  it('calcula correlações determinísticas a partir de 5 amostras', () => {
    const summary = computeEmaCorrelations({
      checkins: [
        {
          answers: { energy: 5, anxiety: 1 },
          dayKey: '2026-12-08',
          dayPart: 'morning',
          occurredAt: '2026-12-08T09:00:00Z',
        },
        {
          answers: { energy: 4, anxiety: 2 },
          dayKey: '2026-12-09',
          dayPart: 'morning',
          occurredAt: '2026-12-09T09:00:00Z',
        },
        {
          answers: { energy: 5, anxiety: 1 },
          dayKey: '2026-12-10',
          dayPart: 'morning',
          occurredAt: '2026-12-10T09:00:00Z',
        },
        {
          answers: { energy: 2, anxiety: 4 },
          dayKey: '2026-12-11',
          dayPart: 'afternoon',
          occurredAt: '2026-12-11T15:00:00Z',
        },
        {
          answers: { energy: 1, anxiety: 5 },
          dayKey: '2026-12-12',
          dayPart: 'afternoon',
          occurredAt: '2026-12-12T15:00:00Z',
        },
      ],
      sessions: [
        { kind: 'focus', completed: true, actualSeconds: 1500, endedAt: '2026-12-08T09:30:00Z' },
        { kind: 'focus', completed: true, actualSeconds: 1500, endedAt: '2026-12-09T09:30:00Z' },
        { kind: 'focus', completed: false, actualSeconds: 600, endedAt: '2026-12-11T15:30:00Z' },
      ],
      signals: [
        { classification: 'distracted', dayKey: '2026-12-11', occurredAt: '2026-12-11T15:10:00Z' },
        { classification: 'productive', dayKey: '2026-12-12', occurredAt: '2026-12-12T15:10:00Z' },
      ],
      tzOffsetMinutes: 0,
    });

    expect(summary.sufficientSample).toBe(true);
    expect(summary.averagesByDimension.energy).toBe(3.4);
    expect(summary.insights.length).toBeGreaterThanOrEqual(2);
    expect(summary.insights.join(' ')).toContain('100%');
    expect(summary.insights.join(' ')).toContain('manhã');
  });
});
