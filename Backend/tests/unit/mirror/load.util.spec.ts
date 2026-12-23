import { decayingAverage, loadNumbers, sessionLoad, zoneOf } from '@src/mirror/rules/load.util';

const days = (n: number, load: number) => new Array<number>(n).fill(load);

describe('carga de trabalho', () => {
  it('uma hora com esforço 5 vale 30 pontos', () => {
    expect(sessionLoad(60, 5)).toBe(30);
  });

  it('a média de dias iguais é o próprio valor, com pouco ou muito histórico', () => {
    for (const n of [1, 28, 200]) expect(decayingAverage(days(n, 40), 42)).toBeCloseTo(40);
    expect(decayingAverage([], 42)).toBe(0);
  });

  it('sem histórico suficiente não há número', () => {
    expect(loadNumbers(days(27, 40))).toBeNull();
    expect(loadNumbers([...days(9, 40), ...days(30, 0)])).toBeNull();
  });

  it('um mês no mesmo ritmo não parece excesso', () => {
    expect(loadNumbers(days(28, 40))).toEqual({ chronic: 40, acute: 40, balance: 0, zone: 'steady' });
  });

  it('uma semana muito acima do costume avisa, e uma parada aparece como leve', () => {
    const heavy = loadNumbers([...days(42, 20), ...days(7, 80)])!;
    expect(heavy.zone).toBe('excess');
    expect(heavy.balance).toBeLessThan(0);
    expect(loadNumbers([...days(42, 40), ...days(7, 0)])!.zone).toBe('light');
  });

  it('as faixas começam no próprio limite', () => {
    expect([1.5, 1.3, 1, 0.7].map((ratio) => zoneOf(ratio * 10, 10))).toEqual([
      'excess',
      'high',
      'steady',
      'light',
    ]);
  });
});
