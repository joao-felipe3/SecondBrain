import { memoryText, milestoneReached } from '../../../src/chronicles/milestone-memory';

describe('memórias de marco', () => {
  it('só marca os múltiplos de 5 cruzados, e vários de uma vez viram o mais alto', () => {
    expect(milestoneReached(4, 5)).toBe(5);
    expect(milestoneReached(5, 6)).toBeNull();
    expect(milestoneReached(3, 12)).toBe(10);
  });

  it('a primeira conta desde o começo; as seguintes, desde a anterior', () => {
    const facts = {
      level: 5,
      previousLevel: null,
      days: null,
      missions: 1,
      focusMinutes: 25,
      projects: [],
      highlights: ['Enviar o relatório'],
    };
    expect(memoryText(facts)).toBe(
      'Do começo até o nível 5: 1 missão concluída e 25 minutos de foco.\nEntre as conquistas: Enviar o relatório.',
    );
    expect(
      memoryText({
        ...facts,
        level: 10,
        previousLevel: 5,
        days: 40,
        missions: 30,
        focusMinutes: 600,
        projects: [{ name: 'SecondBrain', count: 12 }],
        highlights: [],
      }),
    ).toBe(
      'Do nível 5 ao 10, em 40 dias: 30 missões concluídas e 10 h de foco.\nOnde mais avançou: SecondBrain (12).',
    );
  });
});
