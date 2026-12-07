import {
  calibrationNote,
  readCalibration,
  sanitizeEstimate,
} from '../../../../src/projects/services/review/calibration.util';

const estimate = { optimisticHours: 120, likelyHours: 200, pessimisticHours: 320, basis: 'relatos' };

describe('sanitizeEstimate', () => {
  it('aceita uma faixa completa e reordena otimista ≤ provável ≤ pessimista', () => {
    expect(
      sanitizeEstimate({ optimisticHours: 300, likelyHours: 100, pessimisticHours: 200, basis: ' b ' }),
    ).toEqual({ optimisticHours: 100, likelyHours: 200, pessimisticHours: 300, basis: 'b' });
  });

  it.each([
    [{ optimisticHours: 100, likelyHours: null, pessimisticHours: 300 }],
    [{ optimisticHours: 100, likelyHours: 0, pessimisticHours: 300 }],
    [{ optimisticHours: -5, likelyHours: 100, pessimisticHours: 300 }],
    [{ optimisticHours: '100', likelyHours: 200, pessimisticHours: 300 }],
    [{ optimisticHours: 100, likelyHours: 200, pessimisticHours: 99999 }],
    [undefined],
  ])('devolve null quando falta dado ou o número é absurdo: %j', (raw) => {
    expect(sanitizeEstimate(raw)).toBeNull();
  });
});

describe('readCalibration', () => {
  it('calcula o esperado e o desvio do PERT', () => {
    const read = readCalibration(250, estimate);
    expect(read.expectedHours).toBe(206.7);
    expect(read.deviationHours).toBe(33.3);
    expect(read.gapHours).toBe(-43.3);
  });

  it.each([
    [100, 'below'],
    [150, 'tight'],
    [250, 'comfortable'],
    [320, 'comfortable'],
    [400, 'above'],
  ])('plano de %ih cai em "%s"', (planned, verdict) => {
    expect(readCalibration(planned, estimate).verdict).toBe(verdict);
  });
});

describe('calibrationNote', () => {
  it('diz a faixa, o total do plano e onde ele cai', () => {
    const note = calibrationNote(100, estimate);
    expect(note).toContain('de 120h (otimista) a 320h (pessimista)');
    expect(note).toContain('O plano soma 100h');
    expect(note).toContain('ABAIXO do tempo otimista');
  });
});
