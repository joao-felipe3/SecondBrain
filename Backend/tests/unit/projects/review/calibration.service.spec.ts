import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CalibrationService } from '../../../../src/projects/services/review/calibration.service';

const pid = '6b15fcc58ab09ab00647b03b';
const tree = [
  {
    name: 'Entrega',
    children: [
      { _id: 'a', name: 'A', estimatedHours: 40 },
      { _id: 'b', name: 'B', estimatedHours: 60 },
    ],
  },
];
const estimateReply = {
  optimisticHours: 120,
  likelyHours: 200,
  pessimisticHours: 320,
  basis: 'relatos de quem prestou o exame',
};

function setup(opts: { project?: unknown; tree?: unknown; saved?: unknown; reply?: unknown } = {}) {
  const projects = {
    findById: jest.fn().mockResolvedValue(opts.project === undefined ? { name: 'HSK 4' } : opts.project),
  };
  const wbs = { getWBS: jest.fn().mockResolvedValue(opts.tree ?? tree) };
  const research = {
    research: jest.fn().mockResolvedValue({
      method: 'Quem passa leva de 120 a 320 horas.',
      sources: [{ title: 'fórum', url: 'https://f.example/x' }],
      cached: false,
    }),
  };
  const executor = {
    generateContent: jest.fn().mockResolvedValue(JSON.stringify(opts.reply ?? estimateReply)),
  };
  const doc = { _id: 'r1', estimate: opts.saved };
  const reviews = {
    findOne: jest.fn(() => ({ sort: jest.fn().mockResolvedValue(doc) })),
    updateOne: jest.fn().mockResolvedValue({}),
  };
  const service = new CalibrationService(
    projects as never,
    wbs as never,
    research as never,
    executor as never,
    reviews as never,
  );
  return { service, research, executor, reviews };
}

describe('CalibrationService', () => {
  it('pesquisa, extrai a faixa, guarda e compara com as horas do plano', async () => {
    const { service, research, executor, reviews } = setup();
    const out = await service.calibrate(pid);
    expect(research.research).toHaveBeenCalledWith(pid, { kind: 'calibration' });
    expect((executor.generateContent.mock.calls as string[][])[0][0]).toContain('<<<PESQUISA');
    expect(out.plannedHours).toBe(100);
    expect(out.estimate).toEqual(estimateReply);
    expect(out.verdict).toBe('below');
    expect(out.expectedHours).toBe(206.7);
    expect(out.sources).toHaveLength(1);
    expect(reviews.updateOne).toHaveBeenCalledWith({ _id: 'r1' }, { $set: { estimate: estimateReply } });
  });

  it('com a faixa já guardada na pesquisa em cache, não chama a IA de novo', async () => {
    const { service, executor, reviews } = setup({ saved: estimateReply });
    const out = await service.calibrate(pid);
    expect(executor.generateContent).not.toHaveBeenCalled();
    expect(reviews.updateOne).not.toHaveBeenCalled();
    expect(out.estimate).toEqual(estimateReply);
  });

  it('um plano ainda não salvo (rascunho) é calibrado pelas horas informadas, sem ler a WBS', async () => {
    const { service, research, executor } = setup({ tree: [] });
    const out = await service.calibrate(pid, { plannedHours: 250, objective: 'Passar na prova' });
    expect(research.research).toHaveBeenCalledWith(pid, {
      kind: 'calibration',
      objective: 'Passar na prova',
    });
    expect(out.plannedHours).toBe(250);
    expect(out.verdict).toBe('comfortable');
    expect((executor.generateContent.mock.calls as string[][])[0][0]).toContain('Passar na prova');
  });

  it('pesquisa sem números comparáveis: erro claro e nada guardado', async () => {
    const { service, reviews } = setup({
      reply: { optimisticHours: null, likelyHours: null, pessimisticHours: null },
    });
    await expect(service.calibrate(pid)).rejects.toThrow(BadRequestException);
    expect(reviews.updateOne).not.toHaveBeenCalled();
  });

  it('sem WBS, pede o plano antes e não pesquisa', async () => {
    const { service, research } = setup({ tree: [] });
    await expect(service.calibrate(pid)).rejects.toThrow(BadRequestException);
    expect(research.research).not.toHaveBeenCalled();
  });

  it('projeto inexistente, 404', async () => {
    const { service } = setup({ project: null });
    await expect(service.calibrate(pid)).rejects.toThrow(NotFoundException);
  });
});
