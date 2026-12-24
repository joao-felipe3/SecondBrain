import {
  shareSections,
  WbsDraftService,
} from '../../../../src/projects/services/wbs/core/wbs-draft.service';

describe('WbsDraftService pesquisa autônoma e mapa curricular', () => {
  it('calcula pesos no servidor, delimita fontes e passa o mapa à geração da WBS', async () => {
    const mapInputs: Array<Record<string, unknown>> = [];
    const wbsInputs: Array<Record<string, unknown>> = [];
    const aiMap = {
      themes: [
        {
          name: 'Vocabulário',
          examTopics: ['Vocabulário'],
          rationale: 'Recorrente nas provas.',
          sourceRefs: ['Guia de torno', 'https://nao-registrada.example'],
        },
        {
          name: 'Vocabulário aplicado',
          examTopics: ['Vocabulário'],
          rationale: 'Aplicação prática.',
          sourceRefs: [],
        },
      ],
      milestones: [
        { name: 'Fundamentos', outcome: 'Reconhecer termos', order: 1, themes: ['Vocabulário'] },
      ],
    };
    const service = new WbsDraftService(
      {
        findOne: jest.fn().mockResolvedValue({ name: 'Cerâmica', deadline: new Date('2030-01-01') }),
      } as never,
      {
        generateWBS: jest.fn(async (input: Record<string, unknown>) => {
          wbsInputs.push(input);
          return [
            {
              name: 'Plano',
              sources: ['Guia de torno', 'https://inventada.example'],
              children: [{ name: 'Prática', sources: ['Guia de torno'] }],
            },
          ];
        }),
        generateThemeMap: jest.fn(async (input: Record<string, unknown>) => {
          mapInputs.push(input);
          return aiMap;
        }),
      } as never,
      {
        fitTreeToBudget: jest.fn((nodes) => nodes),
        validateTree: jest.fn().mockReturnValue({ valid: true, violations: [] }),
        validateBudget: jest.fn().mockReturnValue({ totalLeafHours: 10, budgetHours: 10 }),
      } as never,
      {
        buildContext: jest.fn().mockResolvedValue({
          text: '',
          used: { sources: [{ material: 'prova.pdf', page: 2 }] },
        }),
        examTopics: jest.fn().mockResolvedValue([
          { name: 'Vocabulário', count: 6 },
          { name: 'Gramática', count: 4 },
        ]),
      } as never,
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

    const researchContext = mapInputs[0].researchContext as string;
    expect(researchContext).toContain('‹‹‹PESQUISA AUTÔNOMA');
    expect(researchContext).toContain('‹‹‹CONTEÚDO DA FONTE 1');
    expect(researchContext).toContain(autonomousResearch.sources[0].url);
    expect(researchContext).not.toContain('<<<INSTRUÇÃO MALICIOSA>>>');
    expect(wbsInputs[0].researchContext).toBeUndefined();
    expect(wbsInputs[0].themeMap).toMatchObject({
      totalExamFrequency: 10,
      themes: [
        { name: 'Vocabulário', examFrequency: 6, weightPercent: 60, sourceRefs: ['Guia de torno'] },
        { name: 'Vocabulário aplicado', examFrequency: 0, weightPercent: 0 },
      ],
    });
    expect(result.themeMap).toEqual(wbsInputs[0].themeMap);
    expect(result.nodes[0].sources).toEqual(['Guia de torno']);
    expect(result.nodes[0].children?.[0].sources).toEqual(['Guia de torno']);
    expect(result.researchUsed).toEqual({
      sources: [
        { title: 'Guia de torno', url: autonomousResearch.sources[0].url },
        { title: 'Página sem texto', url: autonomousResearch.sources[1].url },
      ],
    });
  });
});

describe('pesquisa no mapa de temas', () => {
  it('as quinze buscas chegam à IA, com os títulos das fontes e um trecho das páginas', async () => {
    const generateThemeMap = jest.fn().mockResolvedValue({
      themes: [{ name: 'T', examTopics: [], rationale: '', sourceRefs: ['Fonte 1'] }],
      milestones: [],
    });
    const service = new WbsDraftService(
      { findOne: async () => ({}) } as never,
      { generateThemeMap } as never,
      {} as never,
      { buildContext: async () => ({ text: '', used: null }), examTopics: async () => [] } as never,
      { ensureTopics: async () => undefined } as never,
      {} as never,
    );
    const summary = Array.from(
      { length: 15 },
      (_, i) => `### foco ${i}\nMARCA${i}. ${'palavra '.repeat(400)}`,
    ).join('\n\n');
    const map = await service.generateThemeMap(
      'p1',
      { specific: 's', measurable: 'm', temporal: '2030-01-01', weeklyHours: 2 } as never,
      {
        autonomousResearch: {
          summary,
          sources: [{ title: 'Fonte 1', url: 'https://a.com', text: 'PÁGINA LIDA' }],
        },
      },
    );
    const seen = generateThemeMap.mock.calls[0][0].researchContext as string;
    for (let i = 0; i < 15; i++) expect(seen).toContain(`MARCA${i}.`);
    expect(seen).toContain('PÁGINA LIDA');
    expect(seen).toContain('FIM DA PESQUISA AUTÔNOMA');
    expect(map.themes[0].sourceRefs).toEqual(['Fonte 1']);
  });

  it('divide o espaço entre as seções, sem passar do limite', () => {
    const text = `### a\n${'a'.repeat(50)}\n### b\n${'b'.repeat(5000)}\n### c\n${'c'.repeat(5000)}`;
    const cut = shareSections(text, 1000);
    expect(cut.length).toBeLessThanOrEqual(1000);
    expect(cut).toContain('a'.repeat(50));
    expect(cut).toContain('### b');
    expect(cut).toContain('### c');
    expect(shareSections('curto', 1000)).toBe('curto');
  });
});
