import { describe, it, expect } from 'vitest';
import { summarizeSmartReality } from '~/features/projects/composables/useSmartReality';

describe('summarizeSmartReality', () => {
  it('explica o ajuste quando o prazo pedido não comportava o esforço', () => {
    const r = summarizeSmartReality({
      weeklyHours: 7,
      effort: { minHours: 900, likelyHours: 1200, maxHours: 1600, basis: 'FSI' },
      capacityHours: 399,
      requestedDeadline: '2027-12-31T12:00:00.000Z',
      deadline: '2030-03-31T12:00:00.000Z',
      deadlineAdjusted: true,
    });

    expect(r).not.toBeNull();
    expect(r!.effortText).toBe('~1.200h (900h a 1.600h)');
    expect(r!.paceText).toBe('7h por semana → ~172 semanas de dedicação');
    expect(r!.deadlineText).toBe('31/03/2030');
    expect(r!.adjusted).toBe(true);
    expect(r!.adjustmentText).toContain('31/12/2027');
    expect(r!.adjustmentText).toContain('33%');
    expect(r!.basis).toBe('FSI');
  });

  it('sem ajuste não gera texto de ajuste', () => {
    const r = summarizeSmartReality({
      weeklyHours: 10,
      effort: { minHours: 300, likelyHours: 300, maxHours: 300 },
      deadline: '2027-06-30T12:00:00.000Z',
      deadlineAdjusted: false,
    });

    expect(r!.effortText).toBe('~300h');
    expect(r!.adjusted).toBe(false);
    expect(r!.adjustmentText).toBe('');
  });

  it('retorna null para SMART antigo, sem estimativa de esforço', () => {
    expect(summarizeSmartReality({ weeklyHours: 7 })).toBeNull();
    expect(summarizeSmartReality(null)).toBeNull();
  });
});
