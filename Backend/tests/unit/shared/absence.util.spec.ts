import { AbsentDays, mergeSpans } from '@src/shared/absence/absence.util';

const trip = { from: '2026-12-05', to: '2026-12-08' };

describe('AbsentDays', () => {
  it('junta períodos que se cruzam ou se encostam', () => {
    expect(
      mergeSpans([
        { from: '2026-12-09', to: '2026-12-10' },
        trip,
        { from: '2026-12-20', to: '2026-12-21' },
        { from: '2026-12-06', to: '2026-12-07' },
      ]),
    ).toEqual([
      { from: '2026-12-05', to: '2026-12-10' },
      { from: '2026-12-20', to: '2026-12-21' },
    ]);
  });

  it('o prazo de dentro vale no primeiro dia de volta; o de fora não muda', () => {
    const away = new AbsentDays([trip]);
    expect(away.dueOn('2026-12-05')).toBe('2026-12-09');
    expect(away.dueOn('2026-12-08')).toBe('2026-12-09');
    expect(away.dueOn('2026-12-04')).toBe('2026-12-04');
    expect(away.dueOn('2026-12-09')).toBe('2026-12-09');
  });

  it('conta só os dias presentes', () => {
    const away = new AbsentDays([trip]);
    expect(away.elapsed('2026-12-04', '2026-12-09')).toBe(1);
    expect(away.elapsed('2026-12-06', '2026-12-10')).toBe(2);
    expect(away.elapsed('2026-12-01', '2026-12-04')).toBe(3);
    expect(away.count('2026-12-01', '2026-12-31')).toBe(4);
    expect(away.list('2026-12-07', '2026-12-31')).toEqual(['2026-12-07', '2026-12-08']);
  });
});
