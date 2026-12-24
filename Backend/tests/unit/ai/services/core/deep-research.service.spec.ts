import {
  DeepResearchFailedError,
  DeepResearchService,
  DeepResearchUnavailableError,
  readReport,
} from '@src/ai/services/core/deep-research.service';

const report = {
  id: 'i1',
  status: 'completed',
  steps: [
    { type: 'thought', content: [{ type: 'text', text: 'pensando' }] },
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: '### Currículo',
          annotations: [
            { type: 'url_citation', url: 'https://a.com', title: 'A' },
            { type: 'url_citation', url: 'https://a.com', title: 'A de novo' },
            { type: 'file_citation', url: 'https://nao.com' },
          ],
        },
      ],
    },
  ],
};

function setup(opts: { remaining?: number; model?: string; get?: jest.Mock } = {}) {
  const settle = jest.fn().mockResolvedValue(undefined);
  const release = jest.fn();
  const spend = {
    remainingUsd: jest.fn().mockResolvedValue(opts.remaining ?? 5),
    reserve: jest.fn().mockResolvedValue({ settle, release }),
    correct: jest.fn().mockResolvedValue(undefined),
  };
  const api = {
    create: jest.fn().mockResolvedValue({ id: 'i1', status: 'in_progress' }),
    get: opts.get ?? jest.fn().mockResolvedValue(report),
  };
  const config = {
    get: (key: string) => (key === 'GEMINI_DEEP_RESEARCH_MODEL' ? opts.model : undefined),
  };
  const service = new DeepResearchService(config as never, spend as never);
  jest.spyOn(service as never, 'client').mockResolvedValue(api as never);
  return { service, spend, api, settle, release };
}
const task = () => ({ id: 'i1', model: 'deep-research-preview-04-2026', startedAt: new Date() });

describe('DeepResearchService', () => {
  const env = { ...process.env };
  beforeEach(() => {
    delete process.env.GEMINI_DEEP_RESEARCH_MODEL;
    delete process.env.GEMINI_DEEP_RESEARCH_MAX_CALLS_PER_DAY;
  });
  afterAll(() => {
    process.env = env;
  });

  it('começa em segundo plano com o modelo de deep research e anota a reserva na hora', async () => {
    const { service, api, spend, settle } = setup();
    expect(await service.start('pergunta')).toMatchObject({
      id: 'i1',
      model: 'deep-research-preview-04-2026',
    });
    expect(api.create).toHaveBeenCalledWith({
      agent: 'deep-research-preview-04-2026',
      input: 'pergunta',
      background: true,
      store: true,
    });
    const charge = { model: 'deep-research-preview-04-2026', estimatedUsd: 3 };
    expect(spend.reserve).toHaveBeenCalledWith(charge);
    expect(settle).toHaveBeenCalledWith(charge);
  });

  it('não começa se não couber no teto do dia, e diz o que fazer', async () => {
    const { service, api } = setup({ remaining: 1 });
    expect(await service.status()).toMatchObject({
      available: false,
      reason: expect.stringMatching(/US\$ 3,00.*US\$ 1,00.*AI_DAILY_BUDGET_USD/),
    });
    await expect(service.start('p')).rejects.toBeInstanceOf(DeepResearchUnavailableError);
    expect(api.create).not.toHaveBeenCalled();
  });

  it('"off" desliga, e o limite diário é de duas', async () => {
    expect(await setup({ model: 'off' }).service.status()).toMatchObject({
      available: false,
      model: null,
    });
    const { service } = setup();
    await service.start('1');
    await service.start('2');
    await expect(service.start('3')).rejects.toThrow(/limite/);
  });

  it('recusada na largada, devolve a reserva', async () => {
    const { service, api, settle, release } = setup();
    api.create.mockRejectedValue(new Error('403'));
    await expect(service.start('p')).rejects.toThrow('403');
    expect(release).toHaveBeenCalled();
    expect(settle).not.toHaveBeenCalled();
  });

  it('espera terminar, devolve texto e fontes citadas e acerta o gasto real', async () => {
    const usage = {
      total_input_tokens: 100_000,
      total_output_tokens: 10_000,
      grounding_tool_count: [{ type: 'google_search', count: 10 }],
    };
    const get = jest
      .fn()
      .mockResolvedValueOnce({ id: 'i1', status: 'queued' })
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce({ id: 'i1', status: 'in_progress' })
      .mockResolvedValue({ ...report, usage });
    const { service, spend } = setup({ get });
    expect(await service.wait(task(), 0)).toEqual({
      text: '### Currículo',
      sources: [{ title: 'A', url: 'https://a.com' }],
      model: 'deep-research-preview-04-2026',
    });
    // 0,1M x 4 + 0,01M x 20 + 10 x 0,014 = 0,74, contra os 3 anotados no começo
    expect(spend.correct.mock.calls[0][1]).toBeCloseTo(-2.26);
  });

  it('falha, demora demais e resultado perdido encerram; rede fora do ar não', async () => {
    const wait = (get: jest.Mock, t = task()) => setup({ get }).service.wait(t, 0);
    await expect(
      wait(jest.fn().mockResolvedValue({ id: 'i1', status: 'failed' })),
    ).rejects.toBeInstanceOf(DeepResearchFailedError);
    await expect(
      wait(jest.fn().mockRejectedValue(Object.assign(new Error('x'), { status: 404 }))),
    ).rejects.toBeInstanceOf(DeepResearchFailedError);
    const old = { ...task(), startedAt: new Date(Date.now() - 61 * 60_000) };
    await expect(
      wait(jest.fn().mockResolvedValue({ id: 'i1', status: 'in_progress' }), old),
    ).rejects.toThrow(/60 minutos/);
    const offline = await wait(jest.fn().mockRejectedValue(new Error('rede'))).catch((e: Error) => e);
    expect(offline).not.toBeInstanceOf(DeepResearchFailedError);
    expect((offline as Error).message).toContain('sem pagar outra');
  });

  it('em teste, sem o cliente trocado, nunca chama o Google', async () => {
    const service = new DeepResearchService({ get: () => undefined } as never, {} as never);
    await expect(service.wait(task(), 0)).rejects.toThrow(/ambiente de teste/);
  });

  it('pelo SDK de verdade (rede simulada): Interactions API na v1beta, em segundo plano', async () => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const sent: { method: string; url: string; body: string }[] = [];
    const http = jest.spyOn(globalThis, 'fetch').mockImplementation(async (target, init) => {
      const request = new Request(target, init);
      sent.push({ method: request.method, url: request.url, body: await request.text() });
      const body = request.method === 'POST' ? { id: 'i1', status: 'in_progress' } : report;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    try {
      const spend = {
        remainingUsd: async () => 5,
        reserve: async () => ({ settle: async () => undefined, release: () => undefined }),
        correct: async () => undefined,
      };
      const config = { get: (key: string) => (key === 'GEMINI_API_KEY' ? 'chave-falsa' : undefined) };
      const service = new DeepResearchService(config as never, spend as never);
      const found = await service.wait(await service.start('pergunta'), 0);
      expect(found).toMatchObject({
        text: '### Currículo',
        sources: [{ title: 'A', url: 'https://a.com' }],
      });
      expect(sent.map((s) => s.method)).toEqual(['POST', 'GET']);
      expect(sent[0].url).toContain('/v1beta/interactions');
      expect(sent[1].url).toContain('/v1beta/interactions/i1');
      expect(JSON.parse(sent[0].body)).toMatchObject({
        agent: 'deep-research-preview-04-2026',
        input: 'pergunta',
        background: true,
        store: true,
      });
    } finally {
      http.mockRestore();
      process.env.NODE_ENV = before;
    }
  });

  it('prefere o texto final pronto do SDK', () => {
    expect(readReport({ ...report, output_text: 'Pronto' }).text).toBe('Pronto');
  });
});
