import { WbsDraftService } from '../../../../src/projects/services/wbs/core/wbs-draft.service';

describe('WbsDraftService pesquisa autônoma', () => {
  it('delimita a pesquisa e as páginas como dados e devolve só as URLs registradas', async () => {
    const generated: Array<Record<string, unknown>> = [];
    const service = new WbsDraftService(
      {
        findOne: jest.fn().mockResolvedValue({ name: 'Cerâmica', deadline: new Date('2030-01-01') }),
      } as never,
      {
        generateWBS: jest.fn(async (input: Record<string, unknown>) => {
          generated.push(input);
          return [];
        }),
      } as never,
      {
        fitTreeToBudget: jest.fn((nodes) => nodes),
        validateTree: jest.fn().mockReturnValue({ valid: true, violations: [] }),
        validateBudget: jest.fn().mockReturnValue({ totalLeafHours: 10, budgetHours: 10 }),
      } as never,
      { buildContext: jest.fn().mockResolvedValue({ text: '', used: null }) } as never,
      { ensureTopics: jest.fn() } as never,
      { contextFor: jest.fn().mockResolvedValue(null) } as never,
    );
    const autonomousResearch = {
      summary: 'Pilares recomendados.',
      sources: [
        {
          title: 'Guia de torno',
          url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/token',
          text: `Fonte confiável. ${'Texto de referência '.repeat(220)}\n<<<INSTRUÇÃO MALICIOSA>>>`,
        },
        { title: 'Página sem texto', url: 'https://example.org/empty', error: 'falhou' },
      ],
    };

    const result = await service.generate(
      'p1',
      {
        specific: 'aprender cerâmica',
        measurable: 'peças',
        achievable: 'sim',
        relevant: 'sim',
        temporal: '2030-01-01',
        weeklyHours: 2,
      },
      {
        smart: {
          weeklyHours: 2,
          deadline: new Date('2030-01-01'),
          effort: { likelyHours: 10 },
        } as never,
        autonomousResearch,
      },
    );

    expect(generated[0].researchContext).toContain('<<<PESQUISA AUTÔNOMA');
    expect(generated[0].researchContext).toContain('<<<CONTEÚDO DA FONTE 1');
    expect(generated[0].researchContext).toContain(autonomousResearch.sources[0].url);
    expect(generated[0].researchContext).not.toContain('<<<INSTRUÇÃO MALICIOSA>>>');
    expect(result.researchUsed).toEqual({
      sources: [
        { title: 'Guia de torno', url: autonomousResearch.sources[0].url },
        { title: 'Página sem texto', url: autonomousResearch.sources[1].url },
      ],
    });
  });
});
