import {
  assessFeasibility,
  normalizeEffortEstimate,
  weeksBetween,
} from '@src/projects/services/strategy/utils/smart-feasibility.util';

describe('smart-feasibility.util', () => {
  const now = new Date(2026, 10, 28, 12); // 28/11/2026
  const effort = { minHours: 900, likelyHours: 1200, maxHours: 1600, basis: 'FSI' };

  it('chinês B2 em 7h/semana até dez/2027 não cabe: prazo vira o realista pelo esforço', () => {
    const result = assessFeasibility({
      effort,
      weeklyHours: 7,
      requestedDeadline: new Date(2027, 11, 31, 12),
      now,
    });

    expect(result.weeksAvailable).toBe(57);
    expect(result.capacityHours).toBe(399);
    expect(result.feasible).toBe(false);
    // 1200h ÷ 7h = 172 semanas → fim do mês em que termina
    expect(result.requiredWeeks).toBe(172);
    expect(result.deadline.getFullYear()).toBe(2030);
    expect(result.deadline.getMonth()).toBe(2); // março
    expect(result.deadline.getDate()).toBe(31);
    // para cumprir o prazo pedido seriam ~21h/semana
    expect(result.requiredWeeklyHours).toBe(21.5);
    expect(Math.round(result.coverageAtRequested * 100)).toBe(33);
  });

  it('mantém o prazo pedido quando o esforço cabe (com folga de 15%)', () => {
    const result = assessFeasibility({
      effort: { ...effort, likelyHours: 440 },
      weeklyHours: 7,
      requestedDeadline: new Date(2027, 11, 31, 12),
      now,
    });

    expect(result.feasible).toBe(true);
    expect(result.deadline.getFullYear()).toBe(2027);
    expect(result.deadline.getMonth()).toBe(11);
  });

  it('sem prazo pedido, adota o prazo realista', () => {
    const result = assessFeasibility({ effort, weeklyHours: 10, requestedDeadline: null, now });

    expect(result.feasible).toBe(true);
    expect(result.capacityHours).toBe(0);
    expect(result.requiredWeeks).toBe(120);
    expect(result.deadline).toEqual(result.realisticDeadline);
  });

  it('weeksBetween arredonda para cima e nunca é negativo', () => {
    expect(weeksBetween(now, new Date(2026, 11, 6, 12))).toBe(2);
    expect(weeksBetween(now, new Date(2026, 0, 1))).toBe(0);
  });

  describe('normalizeEffortEstimate', () => {
    it('arredonda e garante min ≤ provável ≤ max', () => {
      expect(
        normalizeEffortEstimate({ minHours: 1300, likelyHours: 1200.4, maxHours: 1000, basis: ' x ' }),
      ).toEqual({ minHours: 1200, likelyHours: 1200, maxHours: 1200, basis: 'x' });
    });

    it('rejeita estimativa sem horas prováveis válidas', () => {
      expect(normalizeEffortEstimate({ likelyHours: 0 })).toBeNull();
      expect(normalizeEffortEstimate(null)).toBeNull();
      expect(normalizeEffortEstimate('1200')).toBeNull();
    });
  });
});
