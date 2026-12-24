import { AutonomousResearchStep } from '../../../../src/projects/agent/steps/autonomous-research.step';
import { fetchWebPageText } from '../../../../src/projects/services/materials/web-source-fetch.util';
import { MethodResearchService } from '../../../../src/projects/services/review/method-research.service';

jest.mock('../../../../src/projects/services/materials/web-source-fetch.util', () => ({
  fetchWebPageText: jest.fn(),
}));

describe('AutonomousResearchStep', () => {
  beforeEach(() => jest.mocked(fetchWebPageText).mockReset());

  const context = {
    projectId: 'p1',
    input: { useAutonomousResearch: true },
    draft: { smart: { summary: 'Aprender cerâmica' } },
    feedback: [],
  };

  it('só executa quando Pesquisa Autônoma foi escolhida', () => {
    const step = new AutonomousResearchStep({} as MethodResearchService);
    expect(step.enabled(context)).toBe(true);
    expect(step.enabled({ ...context, input: { useAutonomousResearch: false } })).toBe(false);
  });

  it('busca páginas apenas nas URLs registradas e mantém falha individual sem perder as demais', async () => {
    const research = {
      research: jest.fn().mockResolvedValue({
        method: 'Pilares e marcos encontrados.',
        cached: false,
        sources: [
          { title: 'Guia A', url: 'https://a.example/guide' },
          { title: 'Guia B', url: 'https://b.example/course' },
        ],
      }),
      cacheWebContent: jest.fn().mockResolvedValue(undefined),
    };
    jest
      .mocked(fetchWebPageText)
      .mockResolvedValueOnce({ finalUrl: 'https://a.example/guide', text: 'Conteúdo A' })
      .mockRejectedValueOnce(new Error('Formato não suportado'));
    const step = new AutonomousResearchStep(research as never);

    const result = await step.run(context);

    expect(research.research).toHaveBeenCalledWith('p1', {
      kind: 'curriculum',
      objective: 'Aprender cerâmica',
    });
    expect(fetchWebPageText).toHaveBeenNthCalledWith(1, 'https://a.example/guide');
    expect(research.cacheWebContent).toHaveBeenCalledWith('p1', 'curriculum', [
      {
        title: 'Guia A',
        url: 'https://a.example/guide',
        text: 'Conteúdo A',
        finalUrl: 'https://a.example/guide',
      },
    ]);
    expect(result).toEqual({
      summary: 'Pilares e marcos encontrados.',
      cached: false,
      sources: [
        {
          title: 'Guia A',
          url: 'https://a.example/guide',
          text: 'Conteúdo A',
          recommended: true,
        },
        { title: 'Guia B', url: 'https://b.example/course', error: 'Formato não suportado' },
      ],
    });
  });

  it('baixa no máximo cinquenta páginas, ainda que o grounding retorne mais links', async () => {
    const sources = Array.from({ length: 60 }, (_, index) => ({
      title: `Guia ${index}`,
      url: `https://example.org/${index}`,
    }));
    const research = {
      research: jest.fn().mockResolvedValue({ method: 'Resumo', cached: true, sources }),
      cacheWebContent: jest.fn().mockResolvedValue(undefined),
    };
    jest.mocked(fetchWebPageText).mockResolvedValue({ finalUrl: '', text: 'Conteúdo' });
    const step = new AutonomousResearchStep(research as never);

    const result = await step.run(context);

    expect(fetchWebPageText).toHaveBeenCalledTimes(50);
    expect(result.sources).toHaveLength(50);
  });

  it('limita os downloads a três fontes simultâneas', async () => {
    const sources = Array.from({ length: 12 }, (_, index) => ({
      title: `Guia ${index}`,
      url: `https://example.org/${index}`,
    }));
    const research = {
      research: jest.fn().mockResolvedValue({ method: 'Resumo', cached: true, sources }),
      cacheWebContent: jest.fn().mockResolvedValue(undefined),
    };
    let active = 0;
    let maxActive = 0;
    jest.mocked(fetchWebPageText).mockImplementation(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      return { finalUrl: '', text: 'Conteúdo' };
    });
    const step = new AutonomousResearchStep(research as never);

    const result = await step.run(context);

    expect(result.sources).toHaveLength(12);
    expect(maxActive).toBe(3);
  });

  it('reusa texto extraído do cache sem abrir outra conexão e ignora URLs não web', async () => {
    const source = { title: 'Guia', url: 'https://example.org/guide' };
    const research = {
      research: jest.fn().mockResolvedValue({
        method: 'Resumo',
        cached: true,
        sources: [source, { title: 'URL inválida', url: 'javascript:alert(1)' }],
        webContent: [{ ...source, text: 'Conteúdo já extraído' }],
      }),
      cacheWebContent: jest.fn(),
    };
    const step = new AutonomousResearchStep(research as never);

    const result = await step.run(context);

    expect(fetchWebPageText).not.toHaveBeenCalled();
    expect(research.cacheWebContent).not.toHaveBeenCalled();
    expect(result.sources).toEqual([{ ...source, text: 'Conteúdo já extraído', recommended: true }]);
  });

  it('junta a mesma página achada por buscas diferentes e a põe entre as principais', async () => {
    const pages: Record<string, { finalUrl: string; text: string }> = {
      'https://busca/1': { finalUrl: 'https://outro.com/x', text: 'Receitas de bolo.' },
      'https://busca/2': { finalUrl: 'https://guia.com/torno', text: 'Guia de cerâmica no torno.' },
      'https://busca/3': { finalUrl: 'https://guia.com/torno', text: 'Guia de cerâmica no torno.' },
    };
    jest.mocked(fetchWebPageText).mockImplementation(async (url) => pages[url]);
    const research = {
      research: jest.fn().mockResolvedValue({
        method: 'Resumo',
        cached: false,
        sources: Object.keys(pages).map((url) => ({ title: url, url })),
        warning: '3 de 15 buscas feitas.',
      }),
      cacheWebContent: jest.fn(),
    };
    const step = new AutonomousResearchStep(research as never);
    const result = await step.run(context);
    expect(result.sources.map((s) => s.url)).toEqual(['https://busca/2', 'https://busca/1']);
    expect(result.sources[0]).not.toHaveProperty('finalUrl');
    expect(step.verify(result)).toEqual(['3 de 15 buscas feitas.']);
  });

  it('habilita e encaminha deep: true quando useDeepResearch estiver marcado', async () => {
    const research = {
      research: jest.fn().mockResolvedValue({
        method: 'Dossiê consolidado',
        cached: false,
        sources: [],
        webContent: [],
      }),
      cacheWebContent: jest.fn(),
    };
    const step = new AutonomousResearchStep(research as never);
    const deepCtx = { ...context, input: { useDeepResearch: true } };

    expect(step.enabled(deepCtx)).toBe(true);
    const result = await step.run(deepCtx);

    expect(research.research).toHaveBeenCalledWith(context.projectId, {
      kind: 'curriculum',
      objective: (context.draft.smart as { summary?: string } | undefined)?.summary,
      deep: true,
    });
    expect(result.deep).toBe(true);
  });
});
