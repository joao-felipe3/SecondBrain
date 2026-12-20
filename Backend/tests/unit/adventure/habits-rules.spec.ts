import { keepVigil, resumeLines, vigilLine } from '../../../src/adventure/rules/habits.util';

const day = (n: number) => new Date(2026, 11, n, 12);

describe('constância e retomada (AV13)', () => {
  it('conta dias seguidos e fala uma vez nos marcos', () => {
    let vigil = keepVigil(null, day(1));
    vigil = keepVigil(vigil, day(2));
    expect(vigilLine(vigil, undefined)).toBeNull();
    vigil = keepVigil(vigil, day(3));
    expect(vigilLine(vigil, undefined)?.text).toContain('lareira');
    expect(vigilLine(vigil, vigil.day)).toBeNull();
    expect(keepVigil(vigil, day(3))).toBe(vigil);
    expect(keepVigil(vigil, day(9)).days).toBe(1);
  });

  it('a cena da retomada é só uma chance', () => {
    expect(resumeLines('mines', () => 0.9)).toEqual([]);
    expect(resumeLines('mines', () => 0).length).toBeGreaterThan(0);
  });
});
