import { inLightWeek, lightWeekFactor, lightWeekReason } from '@src/mirror/rules/light-week.util';

const days = (n: number, load: number) => new Array<number>(n).fill(load);
const week = { from: '2026-03-31', to: '2026-04-06', factor: 0.7 };

describe('semana leve', () => {
  it('sem histórico, ou no ritmo de sempre, não sugere nada', () => {
    expect(lightWeekReason([])).toBeNull();
    expect(lightWeekReason([...days(20, 10), ...days(7, 90)])).toBeNull();
    expect(lightWeekReason(days(90, 40))).toBeNull();
  });

  it('sugere quando a carga está bem acima do costume', () => {
    expect(lightWeekReason([...days(42, 20), ...days(7, 80)])).toBe('excess');
  });

  it('sugere depois de três semanas pesadas seguidas, contra o costume de antes delas', () => {
    expect(lightWeekReason([...days(42, 40), ...days(21, 54)])).toBe('streak');
    // duas só, ou uma no meio dentro do costume
    expect(lightWeekReason([...days(49, 40), ...days(14, 54)])).toBeNull();
    expect(
      lightWeekReason([...days(42, 40), ...days(7, 54), ...days(7, 40), ...days(7, 54)]),
    ).toBeNull();
    // o costume de antes precisa do mesmo histórico mínimo
    expect(lightWeekReason([...days(27, 40), ...days(21, 54)])).toBeNull();
  });

  it('não soma com o Survival, e o Berserk aumenta a partir da capacidade reduzida', () => {
    expect(lightWeekFactor(1, week)).toBe(0.7);
    expect(lightWeekFactor(0.6, week)).toBe(0.6);
    expect(lightWeekFactor(1.2, week)).toBeCloseTo(0.84);
  });

  it('cobre do primeiro ao último dia, incluídos', () => {
    const covered = ['2026-03-30', '2026-03-31', '2026-04-06', '2026-04-07'];
    expect(covered.map((day) => inLightWeek(week, day))).toEqual([false, true, true, false]);
    expect(inLightWeek(null, '2026-03-31')).toBe(false);
  });
});
