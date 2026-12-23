import {
  cycleNumbers,
  suggestedGoal,
  weekGoal,
  weekIndexOf,
  weekRange,
} from '@src/mirror/rules/cycle-plan.util';

describe('plano de algumas semanas (itens 23 e 28)', () => {
  it('as semanas contam do dia em que o plano começou, não da segunda-feira', () => {
    // 23/12/2026 é quarta-feira
    expect(weekIndexOf('2026-12-23', 4, '2026-12-22')).toBeNull();
    expect(weekIndexOf('2026-12-23', 4, '2026-12-29')).toBe(0);
    expect(weekIndexOf('2026-12-23', 4, '2026-12-30')).toBe(1);
    expect(weekIndexOf('2026-12-23', 4, '2027-01-19')).toBe(3);
    expect(weekIndexOf('2026-12-23', 4, '2027-01-20')).toBeNull();
    expect(weekRange('2026-12-23', 1)).toEqual({ from: '2026-12-30', to: '2027-01-05' });
  });

  it('a semana leve diminui a meta só pelos dias que cobre', () => {
    const light = (from: string, to: string) => ({ from, to, factor: 0.7 });
    expect(weekGoal(300, '2026-12-23', null)).toBe(300);
    expect(weekGoal(300, '2026-12-23', light('2026-12-23', '2026-12-29'))).toBe(210);
    // 2 dos 7 dias: 300 × (5 + 2 × 0,7) / 7 = 274, no múltiplo de 5 mais perto
    expect(weekGoal(300, '2026-12-23', light('2026-12-28', '2027-01-03'))).toBe(275);
    expect(weekGoal(300, '2026-12-23', light('2027-01-05', '2027-01-11'))).toBe(300);
  });

  it('a meta sugerida é o costume, e poucos dias de registro não a inflam', () => {
    expect(suggestedGoal(0, 28)).toBeNull();
    expect(suggestedGoal(1200, 28)).toBe(300);
    expect(suggestedGoal(600, 14)).toBe(300);
    // dois dias não viram "sete vezes isto por semana"
    expect(suggestedGoal(200, 2)).toBe(210);
    expect(suggestedGoal(10, 28)).toBe(30);
    expect(suggestedGoal(100_000, 28)).toBe(2400);
  });

  it('junta dias, horas, conclusões e a nota das sessões avaliadas', () => {
    const row = (day: string, minutes: number, quality: number | null) => ({
      day,
      minutes,
      quality,
      projectId: 'p',
    });
    expect(cycleNumbers([row('a', 50, 4), row('a', 25, null), row('b', 25, 5)], 3)).toEqual({
      activeDays: 2,
      minutes: 100,
      tasks: 3,
      quality: { average: 4.5, count: 2 },
    });
    expect(cycleNumbers([], 0).quality).toBeNull();
  });
});
