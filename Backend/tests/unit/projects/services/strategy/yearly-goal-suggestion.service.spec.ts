import { BadGatewayException } from '@nestjs/common';
import { YearlyGoalSuggestionService } from '@src/projects/services/strategy/yearly-goal-suggestion.service';
import { InMemoryProjectRepository } from '../../../helpers/repositories';

const year = (y: number, over: Record<string, unknown> = {}) => ({
  year: y,
  state: 'future',
  goal: null,
  plannedHours: 200,
  doneHours: 0,
  waveNumbers: [1],
  packages: [{ name: 'Simulados HSK', hours: 100 }],
  milestones: [{ date: '2028-01-31T12:00:00.000Z', label: 'Data pedida' }],
  ...over,
});

const setup = (plan: unknown[], answer = '') => {
  const projects = new InMemoryProjectRepository();
  projects.seed({
    id: 'p1',
    name: 'Chinês',
    smartObjective: { summary: 'Passar no HSK 4', measurable: '180 pontos' },
  });
  const pace = { getYearlyPlan: jest.fn().mockResolvedValue(plan) };
  const gemini = { generateContent: jest.fn().mockResolvedValue(answer) };
  const service = new YearlyGoalSuggestionService(projects, pace as any, gemini as any);
  return { service, gemini };
};

describe('YearlyGoalSuggestionService', () => {
  const plan = [
    year(2025, { state: 'past' }),
    year(2026, { state: 'current', goal: 'Dominar o Pinyin' }),
    year(2027),
    year(2028),
  ];

  it('pede só os anos sem meta (do atual em diante) e ignora o que não foi pedido', async () => {
    const { service, gemini } = setup(
      plan,
      JSON.stringify({
        goals: [
          { year: 2028, goal: '  Passar no HSK 3  ' },
          { year: 2027, goal: 'Passar no HSK 2' },
          { year: 2026, goal: 'não pedida' },
          { year: 2027, goal: 'repetida' },
          { year: 2030, goal: 'fora do plano' },
        ],
      }),
    );

    await expect(service.suggest('p1')).resolves.toEqual({
      suggestions: [
        { year: 2027, goal: 'Passar no HSK 2' },
        { year: 2028, goal: 'Passar no HSK 3' },
      ],
    });
    const prompt = gemini.generateContent.mock.calls[0][0] as string;
    expect(prompt).toContain('Passar no HSK 4');
    expect(prompt).toContain('- 2026: Dominar o Pinyin');
    expect(prompt).toContain('- 2027: 200h planejadas. Frentes: Simulados HSK.');
    expect(prompt).not.toContain('- 2025:');
  });

  it('sem anos faltando não chama a IA', async () => {
    const { service, gemini } = setup([year(2026, { goal: 'Feita' })]);
    await expect(service.suggest('p1')).resolves.toEqual({ suggestions: [] });
    expect(gemini.generateContent).not.toHaveBeenCalled();
  });

  it('resposta ilegível vira erro claro', async () => {
    const { service } = setup(plan, 'não sei');
    await expect(service.suggest('p1')).rejects.toThrow(BadGatewayException);
  });
});
