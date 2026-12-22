import {
  buildGuardianReport,
  type ReportRule,
  type ReportSession,
  type ReportSignal,
} from '@src/monitoring/rules/guardian-report.util';
import { localDayKey } from '@src/gamification/rules/game-days.util';

const TZ = 180;
const NOW = new Date('2026-12-22T15:00:00-03:00');
const at = (day: number, time: string) =>
  new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00-03:00`);

const signal = (
  day: number,
  time: string,
  minutes: number,
  extra: Partial<ReportSignal> = {},
): ReportSignal => {
  const occurredAt = at(day, time);
  return {
    dopamineCategory: 'social',
    durationSeconds: minutes * 60,
    occurredAt,
    dayKey: localDayKey(occurredAt, TZ),
    continuation: false,
    ...extra,
  };
};
const build = (
  signals: ReportSignal[],
  extra: { sessions?: ReportSession[]; rules?: ReportRule[] } = {},
) => buildGuardianReport({ signals, sessions: [], rules: [], now: NOW, tzOffsetMinutes: TZ, ...extra });

describe('relatório semanal do Guardião', () => {
  it('semana vazia não inventa nada', () => {
    const report = build([]);
    expect(report).toMatchObject({
      from: '2026-12-16',
      to: '2026-12-22',
      totalSeconds: 0,
      previousSeconds: null,
      categories: [],
      peak: null,
      suggestion: null,
    });
    expect(report.days).toHaveLength(7);
  });

  it('soma por categoria e por dia, e separa a semana anterior', () => {
    const report = build([
      signal(22, '10:00', 10),
      signal(22, '10:10', 5, { continuation: true }),
      signal(16, '00:10', 20, { dopamineCategory: 'news' }),
      signal(15, '23:50', 30),
      signal(8, '12:00', 99),
    ]);
    expect(report.totalSeconds).toBe(35 * 60);
    expect(report.previousSeconds).toBe(30 * 60);
    expect(report.categories).toEqual([
      { id: 'news', seconds: 1200, visits: 1 },
      { id: 'social', seconds: 900, visits: 1 },
    ]);
    expect(report.days.map((d) => d.seconds)).toEqual([1200, 0, 0, 0, 0, 0, 900]);
  });

  it('o pico divide a visita que passa da hora e pode atravessar a meia-noite', () => {
    const report = build([
      signal(20, '23:30', 60),
      signal(21, '09:00', 10, { dopamineCategory: 'news' }),
    ]);
    expect(report.peak).toEqual({ startHour: 23, endHour: 1, seconds: 3600, category: 'social' });
  });

  it('tempo espalhado ou pouco não vira pico', () => {
    expect(build([signal(20, '10:00', 14)]).peak).toBeNull();
    const spread = Array.from({ length: 12 }, (_, i) =>
      signal(20, `${String(i * 2).padStart(2, '0')}:00`, 15),
    );
    expect(build(spread).peak).toBeNull();
  });

  it('diz o que acontecia quando cada visita começou', () => {
    const sessions = [
      { kind: 'focus', startedAt: at(21, '10:00'), endedAt: at(21, '10:25') },
      { kind: 'short-break', startedAt: at(21, '10:25'), endedAt: at(21, '10:30') },
      { kind: 'maker', startedAt: at(21, '14:00'), endedAt: at(21, '15:00') },
    ];
    const report = build(
      [
        signal(21, '10:05', 1),
        signal(21, '10:06', 1, { continuation: true }),
        signal(21, '10:26', 1),
        signal(21, '15:10', 1),
        signal(21, '15:11', 1),
      ],
      { sessions },
    );
    expect(report.moments).toEqual({ focus: 1, break: 1, 'after-focus': 1, other: 1 });
  });

  it('sugere uma regra só para a categoria frequente que ainda não tem uma', () => {
    const many = (dopamineCategory: ReportSignal['dopamineCategory'], minutes: number) =>
      Array.from({ length: 5 }, (_, i) => signal(17 + i, '12:00', minutes, { dopamineCategory }));
    const signals = [...many('social', 20), ...many('news', 10)];
    const rule = (category: 'social' | null, enabled = true): ReportRule => ({
      enabled,
      trigger: { type: 'dopamine-source', category },
      action: { type: 'show-intention' },
    });
    expect(build(signals).suggestion).toMatchObject({
      name: 'Se eu abrir Redes sociais',
      trigger: { type: 'dopamine-source', category: 'social' },
      action: { type: 'show-intention' },
    });
    expect(build(signals, { rules: [rule('social')] }).suggestion?.trigger.category).toBe('news');
    expect(build(signals, { rules: [rule('social', false)] }).suggestion?.trigger.category).toBe(
      'social',
    );
    expect(build(signals, { rules: [rule(null)] }).suggestion).toBeNull();
    expect(build(many('social', 5)).suggestion).toBeNull();
  });
});
