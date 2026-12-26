import {
  collectGroundingSources,
  GeminiExecutorService,
  visibleResponseText,
} from '@src/ai/services/core/gemini-executor.service';
import { freeSpend } from '../../../../support/free-spend';

describe('GeminiExecutorService', () => {
  let service: GeminiExecutorService;
  let mockConfigService: any;
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'GEMINI_API_KEY') return 'mock-api-key';
        if (key === 'GEMINI_MODEL') return 'gemma-4-31b-it';
        if (key === 'GEMINI_FALLBACK_MODEL') return 'gemini-2.5-flash-lite';
        if (key === 'GEMINI_STRONG_MODEL') return 'gemini-2.5-pro';
        if (key === 'GEMINI_STRONG_MODEL_MAX_CALLS_PER_DAY') return '2';
        if (key === 'GEMINI_EMBEDDING_MODEL') return 'text-embedding-004';
        return undefined;
      }),
    };

    service = new GeminiExecutorService(mockConfigService, freeSpend());
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('retém até doze URLs distintas devolvidas pelo grounding', () => {
    const chunks = Array.from({ length: 15 }, (_, index) => ({
      web: { title: `Fonte ${index}`, uri: `https://example.org/${index}` },
    }));
    const sources = collectGroundingSources(chunks);
    expect(sources).toHaveLength(12);
    expect(sources.at(-1)?.url).toBe('https://example.org/11');
  });

  describe('thinkingConfigFor', () => {
    afterEach(() => {
      delete process.env.GEMINI_THINKING_LEVEL;
    });

    it('Gemini 3.x+ pensa pouco por padrão; Gemma e 2.x não recebem o campo', () => {
      expect(service.thinkingConfigFor('gemini-3.8-flash')).toEqual({
        thinkingConfig: { thinkingLevel: 'low' },
      });
      expect(service.thinkingConfigFor('gemini-3.1-pro-preview')).toEqual({
        thinkingConfig: { thinkingLevel: 'low' },
      });
      expect(service.thinkingConfigFor('gemini-2.5-flash-lite')).toEqual({});
      expect(service.thinkingConfigFor('gemma-4-31b-it')).toEqual({});
    });

    it('respeita GEMINI_THINKING_LEVEL e permite desligar', () => {
      process.env.GEMINI_THINKING_LEVEL = 'high';
      expect(service.thinkingConfigFor('gemini-3.8-flash')).toEqual({
        thinkingConfig: { thinkingLevel: 'high' },
      });
      process.env.GEMINI_THINKING_LEVEL = 'off';
      expect(service.thinkingConfigFor('gemini-3.8-flash')).toEqual({});
    });
  });

  it('should initialize correctly with API keys and models', () => {
    expect(service.getModelName()).toBe('gemma-4-31b-it');
    expect(service.getFallbackModelName()).toBe('gemini-2.5-flash-lite');
    expect(service.getStrongModelName()).toBe('gemini-2.5-pro');
    // Gemma não recebe JSON mode automático; o fallback gemini-* recebe.
    expect(service.supportsJsonMode()).toBe(false);
    expect((service as any).supportsJsonModeForModel('gemini-2.5-flash-lite')).toBe(true);
  });

  it('should throw error when no API key is provided', () => {
    const emptyConfig: any = { get: jest.fn().mockReturnValue(undefined) };
    const savedApiKey = process.env.GEMINI_API_KEY;
    const savedGoogleKey = process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;

    expect(() => new GeminiExecutorService(emptyConfig, freeSpend())).toThrow(
      'GEMINI_API_KEY or GOOGLE_API_KEY não está definida no .env',
    );

    if (savedApiKey) process.env.GEMINI_API_KEY = savedApiKey;
    if (savedGoogleKey) process.env.GOOGLE_API_KEY = savedGoogleKey;
  });

  it('should parse GEMINI_JSON_MODE and GEMINI_EMBEDDING_MODEL disabled', () => {
    const customConfig: any = {
      get: jest.fn((key: string) => {
        if (key === 'GEMINI_API_KEY') return 'mock-key';
        if (key === 'GEMINI_JSON_MODE') return 'false';
        if (key === 'GEMINI_EMBEDDING_MODEL') return 'none';
        return undefined;
      }),
    };

    const s = new GeminiExecutorService(customConfig, freeSpend());
    expect(s.supportsJsonMode()).toBe(false);
  });

  describe('pickSearchModel', () => {
    it('usa o modelo forte dentro do teto diário', () => {
      expect(service.pickSearchModel()).toBe('gemini-2.5-pro');
    });

    it('esgotado o teto, a busca cai no modelo de reserva e não no padrão', () => {
      (service as any).strongModelCallsUsed = 2;
      (service as any).strongModelCallsDay = new Date().toISOString().slice(0, 10);
      expect(service.pickSearchModel()).toBe('gemini-2.5-flash-lite');
      expect(service.pickSearchModel('gemini-2.5-pro')).toBe('gemini-2.5-flash-lite');
    });

    it('um modelo pedido que não é o forte passa direto', () => {
      expect(service.pickSearchModel('gemini-2.5-flash-lite')).toBe('gemini-2.5-flash-lite');
    });
  });

  it('a busca na web chama a v1beta: a v1, padrão do SDK, não tem os modelos em prévia', async () => {
    process.env.NODE_ENV = 'development';
    const answer = { candidates: [{ content: { parts: [{ text: 'Pratique todo dia' }] } }] };
    const http = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(JSON.stringify(answer), { status: 200 }));
    try {
      const found = await service.searchGrounded('melhor método', { model: 'gemini-3.1-pro-preview' });
      expect(found.text).toBe('Pratique todo dia');
      const target = http.mock.calls[0][0];
      const url = target instanceof Request ? target.url : target.toString();
      expect(url).toContain('/v1beta/models/gemini-3.1-pro-preview:generateContent');
    } finally {
      http.mockRestore();
    }
  });

  it('should fallback to base model when strong model budget is exhausted', () => {
    // Max calls is 2
    (service as any).strongModelCallsUsed = 2;
    (service as any).strongModelCallsDay = new Date().toISOString().slice(0, 10);

    const picked = (service as any).pickModel('gemini-2.5-pro');
    expect(picked).toBe('gemma-4-31b-it');
  });

  it('should throw error when NODE_ENV is test', async () => {
    process.env.NODE_ENV = 'test';
    await expect(service.generateContent('hello')).rejects.toThrow(
      'Gemini desabilitado em ambiente de teste',
    );
  });

  it('should generate content when NODE_ENV is development', async () => {
    process.env.NODE_ENV = 'development';

    const mockGenerate = jest.fn().mockResolvedValue({
      response: { text: () => 'Response text' },
    });

    (service as any).genAI = {
      getGenerativeModel: jest.fn().mockReturnValue({
        generateContent: mockGenerate,
      }),
    };

    const res = await service.generateContent('hello', {
      maxOutputTokens: 100,
      responseMimeType: 'application/json',
    });
    expect(res).toBe('Response text');
  });

  describe('registro de prompts (Fase 7, Onda D)', () => {
    const fakeModel = () => {
      const getGenerativeModel = jest.fn().mockReturnValue({
        generateContent: jest.fn().mockResolvedValue({ response: { text: () => 'ok' } }),
      });
      (service as any).genAI = { getGenerativeModel };
      return getGenerativeModel;
    };

    it('grava id@versão e o modelo em cada chamada', async () => {
      process.env.NODE_ENV = 'development';
      fakeModel();
      const log = jest.spyOn((service as any).logger, 'log').mockImplementation(() => undefined);
      await service.generateContent('oi', { promptId: 'tasks.split-steps' });
      expect(log).toHaveBeenCalledWith('[tasks.split-steps@v1] model=gemma-4-31b-it');
    });

    it('avisa o prompt acima do orçamento, mesmo em teste (antes de recusar a chamada)', async () => {
      process.env.NODE_ENV = 'test';
      const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
      await expect(
        service.generateContent('x'.repeat(4 * 2000 + 40), { promptId: 'tasks.split-steps' }),
      ).rejects.toThrow('desabilitado');
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('acima do orçamento de 2000'));
    });

    it('prompt `strong` sem modelo pedido usa o modelo forte; com modelo pedido, o pedido', async () => {
      process.env.NODE_ENV = 'development';
      const getGenerativeModel = fakeModel();
      await service.generateContent('oi', { promptId: 'projects.risk-assessment' });
      expect(getGenerativeModel).toHaveBeenLastCalledWith({ model: 'gemini-2.5-pro' });
      await service.generateContent('oi', { promptId: 'projects.risk-assessment', model: 'outro' });
      expect(getGenerativeModel).toHaveBeenLastCalledWith({ model: 'outro' });
      await service.generateContent('oi', { promptId: 'tasks.split-steps' });
      expect(getGenerativeModel).toHaveBeenLastCalledWith({ model: 'gemma-4-31b-it' });
    });

    it('countTokens: em teste e em falha, a estimativa por caracteres', async () => {
      process.env.NODE_ENV = 'test';
      await expect(service.countTokens('abcdefgh')).resolves.toBe(2);
      process.env.NODE_ENV = 'development';
      (service as any).genAI = {
        getGenerativeModel: () => ({ countTokens: jest.fn().mockResolvedValue({ totalTokens: 7 }) }),
      };
      await expect(service.countTokens('abcdefgh')).resolves.toBe(7);
      (service as any).genAI = {
        getGenerativeModel: () => ({ countTokens: jest.fn().mockRejectedValue(new Error('x')) }),
      };
      await expect(service.countTokens('abcdefgh')).resolves.toBe(2);
    });

    it('embedding com modelo dado: falha vira lista vazia', async () => {
      process.env.NODE_ENV = 'development';
      (service as any).genAI = {
        getGenerativeModel: () => ({ embedContent: jest.fn().mockRejectedValue(new Error('404')) }),
      };
      jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
      await expect(service.generateEmbedding('texto', 'gemini-embedding-001')).resolves.toEqual([]);
    });
  });

  it('should switch to the fallback model immediately when the default model fails', async () => {
    process.env.NODE_ENV = 'development';

    const mockGenerate = jest
      .fn()
      .mockRejectedValueOnce({ status: 503, message: 'overloaded' })
      .mockResolvedValueOnce({
        response: { text: () => 'Fallback response' },
      });
    const getGenerativeModel = jest.fn().mockReturnValue({ generateContent: mockGenerate });

    (service as any).genAI = { getGenerativeModel };

    const res = await service.generateContent('prompt');
    expect(res).toBe('Fallback response');
    expect(getGenerativeModel.mock.calls.map((c) => c[0].model)).toEqual([
      'gemma-4-31b-it',
      'gemini-2.5-flash-lite',
    ]);
  });

  it('resposta sem texto do modelo padrão conta como falha e vai para o de reserva', async () => {
    process.env.NODE_ENV = 'development';
    const generateContent = jest
      .fn()
      .mockResolvedValueOnce({
        response: {
          text: () => 'pensando...',
          candidates: [
            { finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'pensando...', thought: true }] } },
          ],
        },
      })
      .mockResolvedValueOnce({ response: { text: () => '[]' } });
    const getGenerativeModel = jest.fn().mockReturnValue({ generateContent });
    (service as any).genAI = { getGenerativeModel };

    await expect(service.generateContent('prompt')).resolves.toBe('[]');
    expect(getGenerativeModel.mock.calls.map((c) => c[0].model)).toEqual([
      'gemma-4-31b-it',
      'gemini-2.5-flash-lite',
    ]);

    // um modelo escolhido por quem chama não é trocado às escondidas: o vazio volta para ele tratar
    generateContent.mockReset().mockResolvedValue({ response: { text: () => '' } });
    await expect(service.generateContent('prompt', { model: 'gemini-3.8-flash' })).resolves.toBe('');
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('should not use the fallback when the caller explicitly requests another model', async () => {
    process.env.NODE_ENV = 'development';

    const mockGenerate = jest.fn().mockRejectedValue({ status: 400, message: 'Bad request' });
    const getGenerativeModel = jest.fn().mockReturnValue({ generateContent: mockGenerate });

    (service as any).genAI = { getGenerativeModel };

    await expect(service.generateContent('prompt', { model: 'gemini-2.5-pro' })).rejects.toThrow(
      'Falha ao gerar conteúdo com a IA do Gemini',
    );
    expect(getGenerativeModel.mock.calls.map((c) => c[0].model)).toEqual(['gemini-2.5-pro']);
  });

  it('should throw RATE_LIMIT error if 429 errors exhaust max retries', async () => {
    process.env.NODE_ENV = 'development';

    const mockGenerate = jest.fn().mockRejectedValue({ status: 429, message: 'Resource exhausted' });

    (service as any).genAI = {
      getGenerativeModel: jest.fn().mockReturnValue({
        generateContent: mockGenerate,
      }),
    };

    // Override setTimeout in test to avoid waiting
    jest.spyOn(global, 'setTimeout').mockImplementation((cb: any) => cb());

    await expect(service.generateContent('prompt')).rejects.toThrow('Gemini rate limit after retries');

    (global.setTimeout as any).mockRestore?.();
  });

  it('should throw general error on fatal non-transient API error', async () => {
    process.env.NODE_ENV = 'development';

    const mockGenerate = jest.fn().mockRejectedValue({ status: 400, message: 'Bad request' });

    (service as any).genAI = {
      getGenerativeModel: jest.fn().mockReturnValue({
        generateContent: mockGenerate,
      }),
    };

    // tem tipo próprio: a rota responde 502, e o aviso de queda não conta como defeito do app
    await expect(service.generateContent('prompt')).rejects.toMatchObject({
      kind: 'ai_unavailable',
      message: 'Falha ao gerar conteúdo com a IA do Gemini',
    });
  });

  it('should handle embedding generation and fallback on error', async () => {
    const mockEmbed = jest.fn().mockResolvedValue({
      embedding: { values: [0.1, 0.2, 0.3] },
    });

    (service as any).genAI = {
      getGenerativeModel: jest.fn().mockReturnValue({
        embedContent: mockEmbed,
      }),
    };

    const embedding = await service.generateEmbedding('test text');
    expect(embedding).toEqual([0.1, 0.2, 0.3]);

    const empty = await service.generateEmbedding('');
    expect(empty).toEqual([]);
  });

  it('should disable embedding on 404 error or unsupported model', async () => {
    (service as any).genAI = {
      getGenerativeModel: jest.fn().mockReturnValue({
        embedContent: jest.fn().mockRejectedValue({ status: 404, message: 'not found' }),
      }),
    };

    const embedding = await service.generateEmbedding('test text');
    expect(embedding).toEqual([]);
    expect((service as any).embeddingDisabled).toBe(true);

    // Subsequent calls return [] immediately
    const next = await service.generateEmbedding('more text');
    expect(next).toEqual([]);
  });
});

describe('visibleResponseText', () => {
  it('descarta a parte de raciocínio (thought) que modelos como o Gemma 4 devolvem', () => {
    const response = {
      text: () => '*   Language: Portuguese...A capital do Brasil é Brasília.',
      candidates: [
        {
          content: {
            parts: [
              { text: '*   Language: Portuguese ("Responda em português").', thought: true },
              { text: 'A capital do Brasil é Brasília.' },
            ],
          },
        },
      ],
    };
    expect(visibleResponseText(response)).toBe('A capital do Brasil é Brasília.');
  });

  it('volta vazio quando só veio raciocínio (resposta cortada no meio do pensamento)', () => {
    const response = {
      text: () => 'pensando...',
      candidates: [{ content: { parts: [{ text: 'pensando...', thought: true }] } }],
    };
    expect(visibleResponseText(response)).toBe('');
  });

  it('sem partes de raciocínio usa o texto do SDK', () => {
    const response = {
      text: () => 'resposta direta',
      candidates: [{ content: { parts: [{ text: 'resposta direta' }] } }],
    };
    expect(visibleResponseText(response)).toBe('resposta direta');
  });
});
