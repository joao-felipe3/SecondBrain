import type { MomentFacts } from '@src/journal/rules/moment-facts.util';
import { copingRuleFor } from '@src/mirror/rules/coping.util';
import { findPatterns, type Pattern } from '@src/mirror/rules/patterns.util';
import { actionFitsTrigger } from '@src/monitoring/rules/intervention-types';

const facts = (extra: Partial<MomentFacts> = {}): MomentFacts => ({
  period: 1,
  taskKind: 'quest',
  tags: [],
  energy: null,
  vague: false,
  ...extra,
});
const times = <T>(n: number, value: T): T[] => Array.from({ length: n }, () => value);
const talk = (bottleneck: 'fatigue' | 'unclear', extra: Partial<MomentFacts> = {}) => ({
  bottleneck,
  facts: facts(extra),
});
const keys = (patterns: Pattern[]) => patterns.map((pattern) => pattern.key);

describe('padrões', () => {
  it('um gargalo que se concentra numa situação diz em quantas vezes se baseia', () => {
    const found = findPatterns(
      [
        ...times(4, talk('fatigue', { period: 3, tags: ['cálculo'] })),
        talk('unclear', { period: 3 }),
        ...times(5, talk('unclear')),
      ],
      [],
      [],
    );
    const tag = found.find((pattern) => pattern.key === 'fatigue@tag:cálculo');
    expect(tag).toMatchObject({ topic: 'fatigue', count: 4, total: 4 });
    expect(found.find((pattern) => pattern.key === 'fatigue@period:3')).toMatchObject({
      count: 4,
      total: 5,
    });
    // o tipo é o mesmo em todas: não há com o que comparar
    expect(keys(found)).not.toContain('fatigue@kind:quest');
  });

  it('três vezes ainda não é padrão', () => {
    const night = times(3, talk('fatigue', { period: 3 }));
    expect(findPatterns([...night, ...times(6, talk('unclear'))], [], []).map((p) => p.topic)).toEqual(
      expect.not.arrayContaining(['fatigue']),
    );
  });

  it('o que se repete sem depender da situação aparece uma vez só', () => {
    expect(findPatterns(times(4, talk('fatigue')), [], [])).toEqual([
      {
        key: 'fatigue@any',
        topic: 'fatigue',
        context: { type: 'any', value: null },
        count: 4,
        total: 4,
      },
    ]);
  });

  it('adiar só vira padrão quando a situação é mais comum do que nas conclusões', () => {
    const postponed = times(5, facts({ vague: true, period: 2 }));
    const night = findPatterns([], postponed, times(8, facts({ period: 2 })));
    expect(keys(night)).toEqual(['postponed@vague']);
    expect(night[0]).toMatchObject({ count: 5, total: 5 });
    expect(findPatterns([], postponed, times(8, facts({ vague: true, period: 2 })))).toEqual([]);
    expect(findPatterns([], postponed, [])).toEqual([]);
  });

  it('sem leitura de Energia, a observação não conta contra nem a favor', () => {
    const low = times(4, facts({ energy: 20 }));
    expect(findPatterns([], low, times(9, facts()))).toEqual([]);
    expect(keys(findPatterns([], low, times(4, facts({ energy: 80 }))))).toEqual([
      'postponed@low-energy',
    ]);
  });
});

describe('regra proposta', () => {
  const pattern = (topic: Pattern['topic'], type: Pattern['context']['type']): Pattern => ({
    key: '',
    topic,
    context: { type, value: null },
    count: 4,
    total: 4,
  });

  it('segue o gargalo e, nos adiamentos, a situação', () => {
    expect(copingRuleFor(pattern('interruptions', 'any')).trigger.type).toBe('focus-interrupted');
    expect(copingRuleFor(pattern('postponed', 'vague')).action.type).toBe('suggest-decompose');
    expect(copingRuleFor(pattern('postponed', 'low-energy')).trigger.type).toBe('low-checkin');
    expect(copingRuleFor(pattern('postponed', 'period')).action.type).toBe('suggest-5min-sprint');
  });

  it('cabe no `if_then_rules` e nunca bloqueia nada', () => {
    for (const topic of [
      'unclear',
      'too-big',
      'missing-material',
      'fatigue',
      'interruptions',
      'avoidance',
      'postponed',
    ] as const) {
      const { name, trigger, action } = copingRuleFor(pattern(topic, 'any'));
      expect(actionFitsTrigger(trigger.type, action.type)).toBe(true);
      expect(action.type).not.toBe('soft-block');
      expect(name.length).toBeLessThanOrEqual(100);
      expect(action.message.length).toBeLessThanOrEqual(220);
    }
  });
});
