import { BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  MAX_REVIEWS_PER_DAY,
  PlanReviewService,
} from '../../../../src/projects/services/review/plan-review.service';
import { WBSNodeDto } from '../../../../src/projects/dto/wbs.dto';

const pid = new Types.ObjectId().toHexString();
const leaf = (id: string, name: string, hours: number, order: number) =>
  ({ _id: id, name, level: 2, estimatedHours: hours, order }) as WBSNodeDto;
const tree = (): WBSNodeDto[] => [
  {
    _id: 'e1',
    name: 'Fundamentos',
    level: 1,
    estimatedHours: 60,
    order: 1,
    children: [leaf('p1', 'Busca', 40, 1), leaf('p2', 'Lógica', 20, 2)],
  },
];

const lean = <T>(value: T) => ({
  lean: () => Promise.resolve(value),
  sort: () => ({
    limit: () => ({ lean: () => Promise.resolve(value) }),
    lean: () => Promise.resolve(value),
  }),
});

function setup(
  opts: {
    reply?: string;
    count?: number;
    previous?: unknown[];
    wbs?: WBSNodeDto[];
    cached?: unknown;
  } = {},
) {
  const projects = {
    findById: jest.fn().mockResolvedValue({
      name: 'IA',
      description: 'Prova',
      smartObjective: { summary: 'Passar na prova' },
    }),
  };
  const tasks = {
    find: jest.fn().mockResolvedValue([
      { isConcluded: true, parentWbsNodeId: 'p1', pomodorosPlanned: 4 },
      { isConcluded: false, parentWbsNodeId: 'p2', pomodorosPlanned: 4 },
    ]),
  };
  const wbs = {
    getWBS: jest.fn().mockResolvedValue(opts.wbs ?? tree()),
    saveWBS: jest.fn().mockResolvedValue([]),
  };
  const pace = {
    getOverview: jest.fn().mockResolvedValue({
      forecast: {
        status: 'tight',
        deadline: '2026-12-20',
        doneHours: 2,
        totalHours: 60,
        weeklyActual: 4,
        requiredWeekly: 9,
      },
    }),
  };
  const results = {
    list: jest.fn().mockResolvedValue([
      {
        date: new Date('2026-12-01'),
        kind: 'simulado',
        title: 'Simulado 1',
        scorePct: 45,
        topics: [{ name: 'Lógica', scorePct: 20 }],
      },
    ]),
  };
  const materials = { examTopics: jest.fn().mockResolvedValue([{ name: 'Lógica', count: 3 }]) };
  const executor = {
    generateContent: jest.fn().mockResolvedValue(
      opts.reply ??
        JSON.stringify({
          summary: 'Atrasado em lógica.',
          diffs: [
            {
              action: 'resize',
              packageId: 'p2',
              hours: 32,
              reason: 'foi mal em lógica',
              evidence: 'Simulado 1: 20% em Lógica',
            },
            { action: 'resize', packageId: 'inventado', hours: 30, reason: 'x', evidence: 'y' },
          ],
        }),
    ),
  };
  const research = {
    latest: jest.fn().mockResolvedValue(null),
    research: jest.fn().mockResolvedValue({
      method: 'Método: prática espaçada e provas antigas primeiro.',
      sources: [{ title: 'exemplo.com', url: 'https://exemplo.com/a' }],
      cached: false,
    }),
  };
  const progress = { find: jest.fn(() => lean([])) };
  const reviews = {
    countDocuments: jest.fn().mockResolvedValue(opts.count ?? 0),
    find: jest.fn(() => lean(opts.previous ?? [])),
    create: jest.fn((doc: Record<string, unknown>) => Promise.resolve({ _id: 'r1', ...doc })),
    findOne: jest.fn().mockImplementation(() => lean(opts.cached ?? null)),
  };
  const service = new PlanReviewService(
    projects as never,
    tasks as never,
    wbs as never,
    pace as never,
    results as never,
    materials as never,
    executor as never,
    research as never,
    progress as never,
    reviews as never,
  );
  return { service, projects, wbs, results, executor, reviews, research };
}

describe('PlanReviewService.propose', () => {
  it('monta o prompt com o plano, o feito e os resultados, e guarda só as mudanças válidas', async () => {
    const { service, executor, reviews } = setup();
    const review = (await service.propose(pid)) as unknown as {
      summary: string;
      diffs: { id: string; packageId: string }[];
    };

    expect(executor.generateContent).toHaveBeenCalledTimes(1);
    const prompt = (executor.generateContent.mock.calls as unknown as string[][])[0][0];
    const options = (executor.generateContent.mock.calls as unknown as { model?: string }[][])[0][1];
    expect(options.model).toBe('gemini-2.5-flash-lite');
    expect(prompt).toContain('id=p1');
    expect(prompt).toContain('Simulado 1');
    expect(prompt).toContain('20%');
    expect(prompt).toContain('situação tight');
    // a mudança em pacote inexistente foi descartada
    expect(review.diffs.map((d) => [d.id, d.packageId])).toEqual([['d1', 'p2']]);
    expect(reviews.create).toHaveBeenCalledTimes(1);
  });

  it('com calibração guardada, a revisão recebe a faixa real e onde o plano cai', async () => {
    const { service, executor, research } = setup();
    research.latest.mockResolvedValue({
      method: 'm',
      sources: [],
      estimate: { optimisticHours: 200, likelyHours: 300, pessimisticHours: 500, basis: 'relatos' },
    });
    await service.propose(pid);
    const prompt = (executor.generateContent.mock.calls as unknown as string[][])[0][0];
    expect(research.latest).toHaveBeenCalledWith(pid, 'calibration', expect.any(Date));
    expect(prompt).toContain('Calibração por dados reais');
    expect(prompt).toContain('de 200h (otimista) a 500h (pessimista)');
    expect(prompt).toContain('ABAIXO do tempo otimista');
  });

  it('sem calibração, o prompt não menciona calibração', async () => {
    const { service, executor } = setup();
    await service.propose(pid);
    const prompt = (executor.generateContent.mock.calls as unknown as string[][])[0][0];
    expect(prompt).not.toContain('Calibração');
  });

  it('manda ao prompt o que o usuário já recusou antes', async () => {
    const previous = [
      {
        diffs: [
          {
            id: 'd1',
            action: 'remove',
            packageId: 'p2',
            reason: 'tirar lógica',
            evidence: 'e',
            decision: 'rejected',
          },
        ],
      },
    ];
    const { service, executor } = setup({ previous });
    await service.propose(pid);
    expect((executor.generateContent.mock.calls as unknown as string[][])[0][0]).toContain(
      'remove: tirar lógica',
    );
  });

  it('não repete como proposta a mudança já recusada', async () => {
    const previous = [
      {
        diffs: [
          {
            id: 'd1',
            action: 'resize',
            packageId: 'p2',
            reason: 'r',
            evidence: 'e',
            decision: 'rejected',
          },
        ],
      },
    ];
    const { service } = setup({ previous });
    const review = (await service.propose(pid)) as unknown as { diffs: unknown[] };
    expect(review.diffs).toEqual([]);
  });

  it('respeita o limite diário sem chamar a IA', async () => {
    const { service, executor } = setup({ count: MAX_REVIEWS_PER_DAY });
    await expect(service.propose(pid)).rejects.toThrow(HttpException);
    expect(executor.generateContent).not.toHaveBeenCalled();
  });

  it('sem WBS, pede para gerar o plano antes', async () => {
    const { service, executor } = setup({ wbs: [] });
    await expect(service.propose(pid)).rejects.toThrow(BadRequestException);
    expect(executor.generateContent).not.toHaveBeenCalled();
  });

  it('projeto inexistente, 404', async () => {
    const { service, projects } = setup();
    projects.findById.mockResolvedValueOnce(null);
    await expect(service.propose(pid)).rejects.toThrow(NotFoundException);
  });
});

describe('PlanReviewService.decide', () => {
  function reviewDoc() {
    const doc = {
      diffs: [
        {
          id: 'd1',
          action: 'resize',
          packageId: 'p2',
          hours: 32,
          reason: 'r',
          evidence: 'e',
          decision: 'pending',
        },
        { id: 'd2', action: 'remove', packageId: 'p1', reason: 'r', evidence: 'e', decision: 'pending' },
        {
          id: 'd3',
          action: 'resize',
          packageId: 'sumiu',
          hours: 20,
          reason: 'r',
          evidence: 'e',
          decision: 'pending',
        },
      ],
      markModified: jest.fn(),
      save: jest.fn().mockResolvedValue(undefined),
      toObject() {
        return { diffs: this.diffs };
      },
    };
    return doc;
  }

  it('aplica o aceito na WBS, pula o que não cabe e registra a recusa', async () => {
    const { service, wbs, reviews } = setup();
    const doc = reviewDoc();
    reviews.findOne.mockResolvedValue(doc);
    const out = await service.decide(pid, new Types.ObjectId().toHexString(), {
      accepted: ['d1', 'd3'],
      rejected: ['d2'],
    });

    expect(out.applied).toEqual(['d1']);
    expect(out.skipped).toEqual(['d3']);
    expect(wbs.saveWBS).toHaveBeenCalledTimes(1);
    const saved = (wbs.saveWBS.mock.calls as unknown as [string, WBSNodeDto[]][])[0][1];
    expect(saved[0].children![1].estimatedHours).toBe(32);
    expect(doc.diffs.map((d) => [d.id, d.decision])).toEqual([
      ['d1', 'accepted'],
      ['d2', 'rejected'],
      ['d3', 'skipped'],
    ]);
    expect(doc.save).toHaveBeenCalled();
  });

  it('só recusando, não mexe no plano', async () => {
    const { service, wbs, reviews } = setup();
    reviews.findOne.mockResolvedValue(reviewDoc());
    await service.decide(pid, new Types.ObjectId().toHexString(), {
      accepted: [],
      rejected: ['d1', 'd2', 'd3'],
    });
    expect(wbs.saveWBS).not.toHaveBeenCalled();
  });

  it('revisão inexistente, 404', async () => {
    const { service, reviews } = setup();
    reviews.findOne.mockResolvedValue(null);
    await expect(
      service.decide(pid, new Types.ObjectId().toHexString(), { accepted: [], rejected: [] }),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('PlanReviewService.researchMethod', () => {
  it('manda a pesquisa como dado ao prompt e guarda método e fontes na revisão', async () => {
    const { service, executor, reviews, research } = setup();
    const review = (await service.researchMethod(pid)) as unknown as {
      kind: string;
      method: string;
      sources: { url: string }[];
    };
    expect(research.research).toHaveBeenCalledTimes(1);
    const prompt = (executor.generateContent.mock.calls as unknown as string[][])[0][0];
    expect(prompt).toContain('<<<PESQUISA');
    expect(prompt).toContain('prática espaçada');
    expect(review.kind).toBe('method');
    expect(review.method).toContain('prática espaçada');
    expect(review.sources).toEqual([{ title: 'exemplo.com', url: 'https://exemplo.com/a' }]);
    expect(reviews.create).toHaveBeenCalledTimes(1);
  });

  it('se a pesquisa falha (limite diário), nada é gerado nem gravado', async () => {
    const { service, executor, reviews, research } = setup();
    research.research.mockRejectedValue(new HttpException('limite', 429));
    await expect(service.researchMethod(pid)).rejects.toThrow(HttpException);
    expect(executor.generateContent).not.toHaveBeenCalled();
    expect(reviews.create).not.toHaveBeenCalled();
  });
});
