import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AiWikiService } from '../../../../../src/ai/services/wiki/ai-wiki.service';
import { WikiQueryDto } from '../../../../../src/ai/dto/wiki-query.dto';

describe('AiWikiService', () => {
  let service: AiWikiService;

  const mockConfigService = {
    get: jest.fn().mockImplementation((key: string) => {
      if (key === 'GEMINI_API_KEY') return undefined;
      return undefined;
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiWikiService,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    await module.init();
    service = module.get<AiWikiService>(AiWikiService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('consulta o conteúdo atual das ADRs em modo offline', async () => {
    const dto: WikiQueryDto = {
      query: 'sessão de um dono só',
      topK: 2,
    };

    const response = await service.queryWiki(dto);

    expect(response.answer).toContain('[Modo offline]');
    expect(response.sources[0]?.path).toBe('Project/adr/025-single-owner-session.md');
    expect(response).not.toHaveProperty('graphNodes');
    expect(response).not.toHaveProperty('graphEdges');
  });
});
