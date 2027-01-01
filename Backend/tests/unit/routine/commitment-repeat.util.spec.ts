import {
  dayOfMonth,
  daysOf,
  happensOn,
  type CommitmentRepeat,
  type RepeatingDate,
} from '@src/routine/commitments/commitment-repeat.util';

const series = (
  date: string,
  repeat: Partial<CommitmentRepeat>,
  exceptions: string[] = [],
): RepeatingDate => ({
  date,
  exceptions,
  repeat: { unit: 'week', every: 1, day: dayOfMonth(date), until: null, ...repeat },
});

describe('repetição de compromissos', () => {
  it('sem repetição, só no dia', () => {
    expect(daysOf({ date: '2027-01-14' }, '2027-01-01', '2027-12-31')).toEqual(['2027-01-14']);
    expect(daysOf({ date: '2027-01-14', repeat: null }, '2027-01-15', '2027-12-31')).toEqual([]);
  });

  it('a cada N dias ou semanas, também na virada do ano e começando no meio', () => {
    expect(daysOf(series('2026-12-20', { unit: 'day', every: 15 }), '2027-01-01', '2027-02-10')).toEqual(
      ['2027-01-04', '2027-01-19', '2027-02-03'],
    );
    expect(daysOf(series('2026-12-24', { every: 2 }), '2027-01-01', '2027-01-31')).toEqual([
      '2027-01-07',
      '2027-01-21',
    ]);
  });

  it('todo mês no dia 31 cai no último dia dos meses curtos', () => {
    const rent = series('2027-01-31', { unit: 'month' });
    expect(daysOf(rent, '2027-01-01', '2027-05-01')).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });

  it('todo ano, e 29 de fevereiro vira 28 nos anos comuns', () => {
    const leap = series('2028-02-29', { unit: 'year' });
    expect(happensOn(leap, '2029-02-28')).toBe(true);
    expect(happensOn(leap, '2029-03-01')).toBe(false);
    expect(happensOn(leap, '2028-03-29')).toBe(false);
    expect(happensOn(leap, '2032-02-29')).toBe(true);
    expect(happensOn(leap, '2032-02-28')).toBe(false);
  });

  it('toda primeira segunda do mês', () => {
    const first = series('2027-01-04', { unit: 'month-weekday' });
    expect(daysOf(first, '2027-01-01', '2027-04-30')).toEqual([
      '2027-01-04',
      '2027-02-01',
      '2027-03-01',
      '2027-04-05',
    ]);
  });

  it('a partir do dia 29, é a última do mês', () => {
    const last = series('2027-01-29', { unit: 'month-weekday', every: 2 });
    expect(daysOf(last, '2027-01-01', '2027-07-31')).toEqual([
      '2027-01-29',
      '2027-03-26',
      '2027-05-28',
      '2027-07-30',
    ]);
  });

  it('respeita o fim e os dias apagados', () => {
    const short = series('2027-01-04', { until: '2027-01-25' }, ['2027-01-11']);
    expect(daysOf(short, '2027-01-01', '2027-12-31')).toEqual([
      '2027-01-04',
      '2027-01-18',
      '2027-01-25',
    ]);
  });
});
