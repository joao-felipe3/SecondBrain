import { MAX_PACKAGES, targetPackageCount } from '@src/projects/services/wbs/utils/wbs-sizing.util';

describe('targetPackageCount', () => {
  it('deriva os pacotes do esforço (~40h cada)', () => {
    expect(targetPackageCount(1200)).toBe(30);
    expect(targetPackageCount(400)).toBe(10);
  });

  it('nunca gera menos de 3 pacotes', () => {
    expect(targetPackageCount(40)).toBe(3);
    expect(targetPackageCount(0)).toBe(3);
    expect(targetPackageCount(Number.NaN)).toBe(3);
  });

  it('em esforços enormes passa do teto para manter os pacotes abaixo de ~70h (regra 8/80)', () => {
    expect(targetPackageCount(1800)).toBe(45);
    const huge = targetPackageCount(5000);
    expect(huge).toBeGreaterThan(MAX_PACKAGES);
    expect(5000 / huge).toBeLessThanOrEqual(70);
  });
});
