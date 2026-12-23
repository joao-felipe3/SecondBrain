import {
  firstFullWeek,
  fullWeeksSince,
  median,
  mondayOf,
  percentOf,
  usualMinutes,
} from '@src/evolution/rules/evolution.util';

describe('regras da tela Evolução', () => {
  it('a semana começa na segunda, também para o domingo', () => {
    expect(mondayOf('2026-12-23')).toBe('2026-12-21');
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
  });

  it('quem começou no meio da semana tem a primeira inteira na segunda seguinte', () => {
    expect(firstFullWeek('2026-12-03')).toBe('2026-12-07');
    expect(firstFullWeek('2026-12-07')).toBe('2026-12-07');
    expect(fullWeeksSince('2026-12-03', '2026-12-21')).toBe(2);
    expect(fullWeeksSince('2026-12-22', '2026-12-21')).toBe(0);
    expect(fullWeeksSince(null, '2026-12-21')).toBe(0);
  });

  it('o normal é a semana do meio, só com um mês, e uma semana fora da curva não o puxa', () => {
    expect(usualMinutes([300, 320, 310])).toBeNull();
    expect(usualMinutes([300, 320, 310, 3000])).toBe(315);
    // só as 26 mais recentes contam
    expect(usualMinutes([...new Array<number>(30).fill(9000), ...new Array<number>(26).fill(60)])).toBe(
      60,
    );
    expect(median([])).toBe(0);
  });

  it('a porcentagem fica entre 0 e 100, e sem total não existe', () => {
    expect([percentOf(5, 20), percentOf(30, 20), percentOf(1, 0)]).toEqual([25, 100, null]);
  });
});
