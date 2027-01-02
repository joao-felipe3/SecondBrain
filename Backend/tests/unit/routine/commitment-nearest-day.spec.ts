import { nearestDay } from '../../../src/routine/commitments/commitment-repeat.util';

const weekly = (until: string | null = null, exceptions: string[] = []) => ({
  date: '2026-12-01',
  repeat: { unit: 'week' as const, every: 1, day: 1, until },
  exceptions,
});

describe('nearestDay', () => {
  it('sem repetição é o próprio dia, mesmo que já tenha passado', () => {
    expect(nearestDay({ date: '2026-01-05' }, '2027-01-02')).toBe('2026-01-05');
  });

  it('numa série é a próxima ocorrência, pulando o dia apagado', () => {
    expect(nearestDay(weekly(), '2027-01-02')).toBe('2027-01-05');
    expect(nearestDay(weekly(null, ['2027-01-05']), '2027-01-02')).toBe('2027-01-12');
  });

  it('numa série que acabou é a última', () => {
    expect(nearestDay(weekly('2026-12-20'), '2027-01-02')).toBe('2026-12-15');
  });

  it('antes de começar é o primeiro dia', () => {
    expect(nearestDay(weekly(), '2026-11-01')).toBe('2026-12-01');
  });
});
