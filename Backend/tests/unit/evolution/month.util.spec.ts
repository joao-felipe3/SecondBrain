import {
  MONTH_KEY,
  defaultMonth,
  lastDayOf,
  monthBefore,
  monthSpans,
} from '@src/evolution/rules/month.util';

describe('resumo do mês: datas', () => {
  it('vira o ano e respeita o tamanho de cada mês', () => {
    expect(monthBefore('2026-01')).toBe('2025-12');
    expect(['2026-02', '2028-02', '2026-04', '2026-12'].map(lastDayOf)).toEqual([
      '2026-02-28',
      '2028-02-29',
      '2026-04-30',
      '2026-12-31',
    ]);
    expect(['2026-12', '2026-13', '2026-1', '26-12'].map((m) => MONTH_KEY.test(m))).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it('na primeira semana abre no mês que acabou', () => {
    expect(defaultMonth('2027-01-07')).toBe('2026-12');
    expect(defaultMonth('2027-01-08')).toBe('2027-01');
  });

  it('o mês em andamento se compara com o mesmo trecho do anterior', () => {
    expect(monthSpans('2026-12', '2026-12-10')).toEqual({
      now: { month: '2026-12', from: '2026-12-01', to: '2026-12-10' },
      before: { month: '2026-11', from: '2026-11-01', to: '2026-11-10' },
    });
    // 31 de março não tem par em fevereiro
    expect(monthSpans('2026-03', '2026-03-30').before.to).toBe('2026-02-28');
  });

  it('no último dia, e depois dele, vale o mês anterior inteiro', () => {
    for (const today of ['2026-02-28', '2026-06-01']) {
      expect(monthSpans('2026-02', today)).toEqual({
        now: { month: '2026-02', from: '2026-02-01', to: '2026-02-28' },
        before: { month: '2026-01', from: '2026-01-01', to: '2026-01-31' },
      });
    }
  });
});
