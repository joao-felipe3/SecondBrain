import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AiWikiService } from '../../src/ai/services/wiki/ai-wiki.service';
import { GeminiExecutorService } from '../../src/ai/services/core/gemini-executor.service';

describe('AiWikiService', () => {
  const createModule = async (
    apiKey?: string,
    executor?: { generateContent: jest.Mock },
  ): Promise<{ service: AiWikiService; module: TestingModule }> => {
    const providers = [
      {
        provide: ConfigService,
        useValue: {
          get: jest.fn((key: string) => (key === 'GEMINI_API_KEY' ? apiKey : undefined)),
        },
      },
      ...(executor ? [{ provide: GeminiExecutorService, useValue: executor }] : []),
      AiWikiService,
    ];
    const module = await Test.createTestingModule({ providers }).compile();
    await module.init();
    return { service: module.get(AiWikiService), module };
  };

  it('busca diretamente as ADRs e retorna apenas as fontes relevantes', async () => {
    const { service, module } = await createModule();
    const result = await service.queryWiki({ query: 'sessão de um dono só', topK: 1 });

    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].path).toBe('Project/adr/025-single-owner-session.md');
    expect(result.sources[0].snippet).toContain('Sessão');
    expect(result).not.toHaveProperty('graphNodes');
    expect(result).not.toHaveProperty('graphEdges');
    await module.close();
  });

  it('usa o conteúdo da ADR como contexto da resposta gerada', async () => {
    const executor = { generateContent: jest.fn().mockResolvedValue('Resposta baseada nas ADRs.') };
    const { service, module } = await createModule('dummy-key', executor);
    const result = await service.queryWiki({ query: 'sessão de um dono só' });

    expect(result.answer).toBe('Resposta baseada nas ADRs.');
    expect(executor.generateContent).toHaveBeenCalledTimes(1);
    expect(executor.generateContent.mock.calls[0][0]).toContain(
      '[Fonte: Project/adr/025-single-owner-session.md',
    );
    await module.close();
  });

  it('não chama a IA nem inventa fontes quando nenhuma ADR corresponde à consulta', async () => {
    const executor = { generateContent: jest.fn() };
    const { service, module } = await createModule('dummy-key', executor);
    const result = await service.queryWiki({ query: 'zzzxqv 918273' });

    expect(result.sources).toEqual([]);
    expect(result.answer).toContain('Nenhuma ADR relevante');
    expect(executor.generateContent).not.toHaveBeenCalled();
    await module.close();
  });

  it('informa quando a síntese falha e mantém as fontes encontradas', async () => {
    const executor = { generateContent: jest.fn().mockRejectedValue(new Error('provider unavailable')) };
    const { service, module } = await createModule('dummy-key', executor);
    const result = await service.queryWiki({ query: 'sessão de um dono só' });

    expect(result.answer).toContain('[Falha na síntese por IA]');
    expect(result.sources[0].path).toBe('Project/adr/025-single-owner-session.md');
    await module.close();
  });
});
