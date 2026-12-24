import { BadRequestException, HttpException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BudgetExceededError } from '../../../../src/ai/services/core/call-budget';
import { DeepResearchFailedError } from '../../../../src/ai/services/core/deep-research.service';
import { MethodResearchService } from '../../../../src/projects/services/review/method-research.service';

const pid = new Types.ObjectId().toHexString();
const lean = <T>(value: T) => ({ sort: () => ({ lean: () => Promise.resolve(value) }) });

function setup(opts: { cached?: unknown; count?: number; found?: { text: string } } = {}) {
  const projects = {
    findById: jest.fn().mockResolvedValue({ name: 'Chinês', description: 'falar chinês' }),
  };
  const wbs = { getWBS: jest.fn().mockRejectedValue(new Error('sem plano ainda')) };
  const executor = {
    searchGrounded: jest.fn().mockResolvedValue({
      text: opts.found?.text ?? 'Método: imersão e revisão espaçada.',
      sources: [{ title: 'exemplo.com', url: 'https://exemplo.com/a' }],
      model: 'forte',
    }),
  };
  const created: Array<Record<string, unknown>> = [];
  const reviews = {
    findOne: jest.fn().mockImplementation(() => lean(opts.cached ?? null)),
    find: jest.fn().mockImplementation((query: { kind?: string }) => ({
      sort: () => ({
        lean: () =>
          Promise.resolve(
            query.kind === 'curriculum'
              ? [
                  ...(Array.isArray(opts.cached) ? opts.cached : opts.cached ? [opts.cached] : []),
                  ...created,
                ]
              : [],
          ),
      }),
    })),
    countDocuments: jest.fn().mockResolvedValue(opts.count ?? 0),
    create: jest.fn().mockImplementation(async (doc: Record<string, unknown>) => {
      created.push(doc);
      return doc;
    }),
    updateOne: jest.fn().mockResolvedValue({}),
  };
  const deep = {
    start: jest.fn().mockResolvedValue({ id: 'i1', model: 'deep', startedAt: new Date() }),
    wait: jest.fn().mockResolvedValue({ text: 'Dossiê.', sources: [], model: 'deep' }),
  };
  const service = new MethodResearchService(
    projects as never,
    wbs as never,
    executor as never,
    reviews as never,
    deep as never,
  );
  return { service, executor, reviews, deep, created };
}

describe('MethodResearchService', () => {
  it('busca na web mesmo sem plano e guarda a pesquisa como fresca', async () => {
    const { service, executor, reviews } = setup();
    const out = await service.research(pid, { objective: 'Passar no HSK 4' });
    expect(executor.searchGrounded).toHaveBeenCalledTimes(1);
    expect((executor.searchGrounded.mock.calls[0] as string[])[0]).toContain('Passar no HSK 4');
    expect(out).toMatchObject({ cached: false, method: expect.stringContaining('imersão') });
    expect(reviews.create).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'method', fresh: true, diffs: [] }),
    );
  });

  it('dentro de 30 dias reaproveita o texto, sem nova busca nem novo registro', async () => {
    const { service, executor, reviews } = setup({
      cached: { method: 'Antiga.', sources: [{ title: 't', url: 'https://x.com' }] },
    });
    const out = await service.research(pid);
    expect(out).toEqual({
      method: 'Antiga.',
      sources: [{ title: 't', url: 'https://x.com' }],
      cached: true,
    });
    expect(executor.searchGrounded).not.toHaveBeenCalled();
    expect(reviews.create).not.toHaveBeenCalled();
  });

  it('segunda busca no mesmo dia, 429, sem gastar o modelo forte', async () => {
    const { service, executor } = setup({ count: 1 });
    await expect(service.research(pid)).rejects.toThrow(HttpException);
    expect(executor.searchGrounded).not.toHaveBeenCalled();
  });

  it('busca sem texto: erro claro e nada gravado', async () => {
    const { service, reviews } = setup({ found: { text: '  ' } });
    await expect(service.research(pid)).rejects.toThrow(BadRequestException);
    expect(reviews.create).not.toHaveBeenCalled();
  });

  it('contextFor delimita a pesquisa como dado e devolve as fontes; sem pesquisa, null', async () => {
    const withData = setup({
      cached: { method: 'Texto pesquisado.', sources: [{ title: 'a', url: 'https://a.com' }] },
    });
    const ctx = await withData.service.contextFor(pid);
    expect(ctx?.text).toContain('<<<PESQUISA\nTexto pesquisado.\nPESQUISA>>>');
    expect(ctx?.sources).toHaveLength(1);
    expect(await setup().service.contextFor(pid)).toBeNull();
  });

  it('pré-mortem e requisitos usam o próprio prompt, têm cache e teto próprios', async () => {
    const pre = setup();
    await pre.service.research(pid, { kind: 'premortem' });
    expect((pre.executor.searchGrounded.mock.calls[0] as string[])[0]).toContain('desistem');
    expect(pre.reviews.create).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'premortem', fresh: true }),
    );
    expect(pre.reviews.findOne.mock.calls[0][0]).toMatchObject({ kind: 'premortem' });
    expect(pre.reviews.countDocuments.mock.calls[0][0]).toMatchObject({ kind: 'premortem' });

    const cal = setup();
    await cal.service.research(pid, { kind: 'calibration' });
    expect((cal.executor.searchGrounded.mock.calls[0] as string[])[0]).toContain('HORAS TOTAIS');
    expect(cal.reviews.create).toHaveBeenCalledWith(expect.objectContaining({ kind: 'calibration' }));

    const norms = setup();
    await norms.service.research(pid, { kind: 'norms' });
    expect((norms.executor.searchGrounded.mock.calls[0] as string[])[0]).toContain('legais');
  });

  it('divide a pesquisa do currículo em quinze focos, agrega fontes e aplica o cache por tipo', async () => {
    const { service, executor, reviews } = setup();
    const result = await service.research(pid, {
      objective: 'Aprender marcenaria básica',
      kind: 'curriculum',
    });
    expect(executor.searchGrounded).toHaveBeenCalledTimes(15);
    expect((executor.searchGrounded.mock.calls[0] as [string])[0]).toContain(
      'Aprender marcenaria básica',
    );
    expect((executor.searchGrounded.mock.calls[0] as [string])[0]).toContain('Foco desta busca:');
    expect(executor.searchGrounded).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ promptId: 'projects.curriculum-research' }),
    );
    expect(reviews.create).toHaveBeenCalledTimes(15);
    expect(reviews.create).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'curriculum', fresh: true, researchFocus: expect.any(String) }),
    );
    expect(reviews.find.mock.calls[0][0]).toMatchObject({ kind: 'curriculum' });
    expect(result.sources).toHaveLength(1);
    expect(result.method.indexOf('visão geral')).toBeLessThan(result.method.indexOf('avaliar domínio'));
    expect((await service.research(pid, { kind: 'curriculum' })).cached).toBe(true);
    expect(executor.searchGrounded).toHaveBeenCalledTimes(15);
  });

  it('limita o currículo ao saldo diário e continua focos faltantes no dia seguinte', async () => {
    const first = setup({ count: 13 });
    await first.service.research(pid, { kind: 'curriculum' });
    expect(first.executor.searchGrounded).toHaveBeenCalledTimes(2);
    expect(first.reviews.create).toHaveBeenCalledTimes(2);

    const noBudget = setup({ count: 15 });
    await expect(noBudget.service.research(pid, { kind: 'curriculum' })).rejects.toThrow(HttpException);
    expect(noBudget.executor.searchGrounded).not.toHaveBeenCalled();
  });

  it('sem crédito, para na primeira busca e diz o motivo', async () => {
    const { service, executor } = setup();
    executor.searchGrounded.mockRejectedValue(
      Object.assign(new Error('402 Payment Required'), { status: 402 }),
    );
    await expect(service.research(pid, { kind: 'curriculum' })).rejects.toThrow(/crédito ou a cota/);
    expect(executor.searchGrounded).toHaveBeenCalledTimes(1);
  });

  it('IA fora do ar: desiste depois de três falhas seguidas', async () => {
    const { service, executor } = setup();
    executor.searchGrounded.mockRejectedValue(new Error('503'));
    await expect(service.research(pid, { kind: 'curriculum' })).rejects.toThrow(/não respondeu/);
    expect(executor.searchGrounded).toHaveBeenCalledTimes(3);
  });

  it('crédito que acaba no meio: fica com o que já achou e avisa quanto faltou', async () => {
    const { service, executor } = setup();
    const found = { text: 'Achado.', sources: [], model: 'forte' };
    executor.searchGrounded
      .mockReset()
      .mockResolvedValueOnce(found)
      .mockResolvedValueOnce(found)
      .mockRejectedValue(Object.assign(new Error('sem saldo'), { status: 402 }));
    const out = await service.research(pid, { kind: 'curriculum' });
    expect(out.cached).toBe(false);
    expect(out.warning).toContain('2 de 15 buscas');
    expect(executor.searchGrounded).toHaveBeenCalledTimes(3);
  });

  it('o teto de chamadas da execução do agente sobe para quem chamou', async () => {
    const { service, executor } = setup();
    executor.searchGrounded.mockRejectedValue(new BudgetExceededError('searches', 1));
    await expect(service.research(pid, { kind: 'curriculum' })).rejects.toBeInstanceOf(
      BudgetExceededError,
    );
  });

  describe('pesquisa profunda', () => {
    const run = (service: MethodResearchService) =>
      service.research(pid, { kind: 'curriculum', deep: true, objective: 'Tocar violão' });

    it('usa o modelo de deep research, sem nenhuma busca comum, e guarda o id antes de esperar', async () => {
      const { service, executor, deep, reviews } = setup();
      const out = await run(service);
      expect(deep.start.mock.calls[0][0]).toContain('Tocar violão');
      expect(executor.searchGrounded).not.toHaveBeenCalled();
      expect(out).toMatchObject({ cached: false });
      expect(reviews.create).toHaveBeenCalledWith(
        expect.objectContaining({ method: '', deepTask: expect.objectContaining({ id: 'i1' }) }),
      );
      expect(reviews.create.mock.invocationCallOrder[0]).toBeLessThan(
        deep.wait.mock.invocationCallOrder[0],
      );
      expect(reviews.updateOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          $set: expect.objectContaining({ method: 'Dossiê.' }),
          $unset: { deepTask: 1 },
        }),
      );
    });

    it('com dossiê guardado, não paga outro', async () => {
      const saved = setup({ cached: { method: 'D', sources: [], researchFocus: 'deep-research' } });
      expect((await run(saved.service)).cached).toBe(true);
      expect(saved.deep.start).not.toHaveBeenCalled();
    });

    it('buscas comuns guardadas não impedem o dossiê', async () => {
      const normal = setup();
      normal.created.push({ method: 'x', sources: [], researchFocus: 'pilares' });
      await run(normal.service);
      expect(normal.deep.start).toHaveBeenCalledTimes(1);
    });

    it('pesquisa que já tinha começado é esperada de novo, sem começar outra', async () => {
      const { service, deep, reviews } = setup();
      const deepTask = { id: 'antiga', model: 'deep', startedAt: new Date() };
      reviews.findOne.mockImplementation(() => lean({ _id: 'p', method: '', deepTask }));
      await run(service);
      expect(deep.start).not.toHaveBeenCalled();
      expect(deep.wait).toHaveBeenCalledWith(deepTask);
    });

    it('sem resultado esquece o id; queda de rede guarda para retomar', async () => {
      const failed = setup();
      failed.deep.wait.mockRejectedValue(new DeepResearchFailedError('sem resultado'));
      await expect(run(failed.service)).rejects.toThrow('sem resultado');
      expect(failed.reviews.updateOne).toHaveBeenCalledWith(expect.anything(), {
        $unset: { deepTask: 1 },
      });
      const offline = setup();
      offline.deep.wait.mockRejectedValue(new Error('rede'));
      await expect(run(offline.service)).rejects.toThrow('rede');
      expect(offline.reviews.updateOne).not.toHaveBeenCalled();
    });
  });

  it('contextFor de cada tipo traz o título certo', async () => {
    const cached = { method: 'Texto.', sources: [] };
    const ctx = await setup({ cached }).service.contextFor(pid, 'premortem');
    expect(ctx?.text).toContain('motivos reais de falha');
  });

  it('guarda texto extraído no cache privado da pesquisa sem indexar material', async () => {
    const { service, reviews } = setup({
      cached: {
        _id: 'research-id',
        method: 'Pilares.',
        sources: [{ title: 'Guia', url: 'https://example.org/guide' }],
        webContent: [{ title: 'Guia', url: 'https://example.org/guide', text: 'Parte anterior.' }],
      },
    });
    await service.cacheWebContent(pid, 'curriculum', [
      { title: 'Guia novo', url: 'https://example.org/next', text: 'Conteúdo da página.' },
    ]);
    expect(reviews.updateOne).toHaveBeenCalledWith(
      { _id: 'research-id' },
      {
        $set: {
          webContent: [
            { title: 'Guia', url: 'https://example.org/guide', text: 'Parte anterior.' },
            { title: 'Guia novo', url: 'https://example.org/next', text: 'Conteúdo da página.' },
          ],
        },
      },
    );
  });
});
