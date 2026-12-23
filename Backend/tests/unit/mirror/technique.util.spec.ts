import type { MomentFacts } from '@src/journal/rules/moment-facts.util';
import type { PatternContext } from '@src/mirror/rules/patterns.util';
import { focusPortrait } from '@src/mirror/rules/portrait.util';
import { TECHNIQUE_LIMITS, TECHNIQUE_TEXT, fitsTask } from '@src/mirror/rules/technique.util';

const facts: MomentFacts = {
  period: 3,
  taskKind: 'quest',
  tags: ['cálculo'],
  energy: null,
  vague: false,
};

describe('técnicas pessoais', () => {
  it('combinam pela situação; sem situação, só com tarefa já adiada', () => {
    const now = { facts, postponeCount: 0 };
    expect(fitsTask({ type: 'tag', value: 'cálculo' }, now)).toBe(true);
    expect(fitsTask({ type: 'tag', value: 'inglês' }, now)).toBe(false);
    expect(fitsTask({ type: 'period', value: '3' }, now)).toBe(true);
    // sem leitura de Energia não dá para saber
    expect(fitsTask({ type: 'low-energy', value: null }, now)).toBe(false);
    const broad: Array<PatternContext | null> = [
      null,
      { type: 'any', value: null },
      { type: 'kind', value: 'quest' },
    ];
    for (const context of broad) {
      expect(fitsTask(context, now)).toBe(false);
      expect(fitsTask(context, { facts, postponeCount: 2 })).toBe(true);
    }
  });

  it('o texto que vem de um padrão cabe nos limites', () => {
    for (const { when, then } of Object.values(TECHNIQUE_TEXT)) {
      expect(when.length).toBeLessThanOrEqual(TECHNIQUE_LIMITS.when);
      expect(then.length).toBeLessThanOrEqual(TECHNIQUE_LIMITS.then);
    }
  });
});

describe('retrato', () => {
  const sample = (hour: number, minutes: number, quality: number | null = null) => ({
    atMinute: hour * 60,
    minutes,
    quality,
  });

  it('só diz a melhor parte do dia com horas suficientes e concentradas', () => {
    expect(focusPortrait([sample(9, 200)]).bestPeriod).toBeNull();
    expect(focusPortrait([sample(9, 300), sample(20, 100)]).bestPeriod).toEqual({
      period: 1,
      share: 0.75,
    });
    const spread = [1, 9, 14, 20].map((hour) => sample(hour, 100));
    expect(focusPortrait(spread).bestPeriod).toBeNull();
  });

  it('a qualidade média pede 5 notas', () => {
    expect(focusPortrait([1, 2, 3, 4].map((n) => sample(9, 25, n))).quality).toBeNull();
    expect(focusPortrait([3, 4, 4, 5, 5].map((n) => sample(9, 25, n))).quality).toEqual({
      average: 4.2,
      count: 5,
    });
    expect(focusPortrait([])).toEqual({ bestPeriod: null, quality: null });
  });
});
