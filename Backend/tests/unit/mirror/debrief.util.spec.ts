import { isVague, momentFacts } from '@src/journal/rules/moment-facts.util';
import { deviationOf, questionsFor, weightOf } from '@src/mirror/rules/debrief.util';

const figures = (minutes: number, plannedMinutes: number, postponeCount = 0) => ({
  minutes,
  plannedMinutes,
  postponeCount,
});

describe('conversa ao terminar: o que conta como desvio', () => {
  it('o dobro, a metade ou 3 adiamentos', () => {
    expect(deviationOf(figures(100, 50))).toEqual({ time: 'over', postponed: false });
    expect(deviationOf(figures(50, 100))).toEqual({ time: 'under', postponed: false });
    expect(deviationOf(figures(60, 50, 3))).toEqual({ time: null, postponed: true });
    expect(deviationOf(figures(99, 50, 2))).toBeNull();
    expect(deviationOf(figures(51, 100))).toBeNull();
  });

  it('diferença de poucos minutos não vale conversa, e sem tempo registrado não há desvio de tempo', () => {
    expect(deviationOf(figures(20, 10))).toBeNull();
    expect(deviationOf(figures(0, 100))).toBeNull();
    expect(deviationOf(figures(100, 0))).toBeNull();
  });

  it('nunca passa de 3 perguntas', () => {
    expect(questionsFor({ time: 'over', postponed: true })).toEqual(['bottleneck', 'estimate', 'fix']);
    expect(questionsFor({ time: 'under', postponed: true })).toEqual(['bottleneck', 'worked', 'fix']);
    expect(questionsFor({ time: 'under', postponed: false })).toEqual(['worked', 'estimate']);
  });

  it('passar do tempo vem antes de adiar, que vem antes de sobrar tempo', () => {
    const weight = (f: ReturnType<typeof figures>) => weightOf(deviationOf(f)!, f);
    expect(weight(figures(100, 50))).toBeGreaterThan(weight(figures(50, 50, 9)));
    expect(weight(figures(50, 50, 3))).toBeGreaterThan(weight(figures(100, 900)));
  });
});

describe('a situação do momento', () => {
  it('é vaga só quando nada diz o que fazer', () => {
    expect(isVague({ name: 'Ver aquilo', description: 'depois' })).toBe(true);
    expect(isVague({ description: 'Ler o capítulo 4 e resumir' })).toBe(false);
    expect(isVague({ definitionOfDone: 'Resumo escrito' })).toBe(false);
    expect(isVague({ checklist: ['abrir'] })).toBe(false);
  });

  it('usa a hora de quem usa', () => {
    const at = new Date('2026-03-10T00:30:00.000Z');
    const facts = momentFacts({ themeTag: ['Chinês'], kind: 'quest' }, at, 180, 40);
    expect(facts).toEqual({ period: 3, taskKind: 'quest', tags: ['chinês'], energy: 40, vague: true });
  });
});
