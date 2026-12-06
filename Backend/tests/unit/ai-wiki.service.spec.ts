import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AiWikiService } from '../../src/ai/services/wiki/ai-wiki.service';
import { WikiQueryDto } from '../../src/ai/dto/wiki-query.dto';

describe('AiWikiService', () => {
  let service: AiWikiService;
  const mockConfig = { get: jest.fn().mockReturnValue('dummy-key') } as unknown as ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [AiWikiService, { provide: ConfigService, useValue: mockConfig }],
    }).compile();
    service = module.get<AiWikiService>(AiWikiService);
    // Inject sample data
    (service as any)['nodes'] = [
      { id: 'n1', label: 'ModuleA', type: 'module', path: 'src/moduleA.ts', content: '' },
      { id: 'n2', label: 'ServiceB', type: 'service', path: 'src/serviceB.ts', content: '' },
    ];
    (service as any)['edges'] = [{ source: 'n1', target: 'n2', relationship: 'depends_on' }];
    (service as any)['vectorItems'] = [
      { id: 'n1', path: 'src/moduleA.ts', snippet: 'module A content', embedding: [0.1, 0.2, 0.3] },
      { id: 'n2', path: 'src/serviceB.ts', snippet: 'service B content', embedding: [0.2, 0.1, 0.4] },
    ];
  });

  it('should return a response with sources and graph data', async () => {
    const dto: WikiQueryDto = { query: 'example', topK: 2, maxDepth: 1 };
    const result = await service.queryWiki(dto);
    expect(result).toHaveProperty('answer');
    expect(result.sources).toBeDefined();
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.graphNodes.length).toBeGreaterThan(0);
    expect(result.graphEdges.length).toBeGreaterThan(0);
  });

  /** O wiki fala com a IA pelo executor (Fase 7, Onda D): aqui ele é falso, e a chave existe. */
  const fakeGemini = (embedding: number[] = [0.1, 0.2, 0.3]) => {
    const executor = {
      generateContent: jest.fn().mockResolvedValue('resposta'),
      generateEmbedding: jest.fn().mockResolvedValue(embedding),
    };
    (service as any)['executor'] = executor;
    (service as any)['configService'] = {
      get: jest.fn((key: string) => (key === 'GEMINI_API_KEY' ? 'dummy-key' : undefined)),
    };
    return executor;
  };

  it('responde com um modelo disponível, pelo registro, e representa a pergunta como o índice', async () => {
    const executor = fakeGemini();
    const result = await service.queryWiki({ query: 'example' });
    expect(result.answer).toBe('resposta');
    expect(executor.generateEmbedding).toHaveBeenCalledWith('example', 'gemini-embedding-001');
    const [prompt, options] = executor.generateContent.mock.calls[0];
    expect(options).toEqual({ model: 'gemini-2.5-flash-lite', promptId: 'wiki.answer' });
    expect(prompt).toContain('Pergunta: example');
    expect(prompt).toContain('[Fonte: src/');
  });

  it('com índice local não pede embedding à API', async () => {
    (service as any)['vectorItems'] = [
      { id: 'n1', path: 'src/moduleA.ts', snippet: 'a', embedding: new Array(64).fill(0.125) },
    ];
    const executor = fakeGemini();
    const result = await service.queryWiki({ query: 'example' });
    expect(executor.generateEmbedding).not.toHaveBeenCalled();
    expect(executor.generateContent).toHaveBeenCalledTimes(1);
    expect(result.sources[0].score).toBeGreaterThan(0);
  });

  it('falha da API cai no cálculo local sem quebrar a consulta', async () => {
    const executor = fakeGemini([]); // o executor devolve vazio quando o embedding falha
    executor.generateContent.mockRejectedValue(new Error('404'));
    const result = await service.queryWiki({ query: 'example' });
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.answer).toContain('referências principais');
  });

  it('sem executor (sem chave), responde só com a busca local', async () => {
    (service as any)['executor'] = undefined;
    const result = await service.queryWiki({ query: 'example' });
    expect(result.answer).toContain('[Modo Offline/Busca Local]');
  });
});
