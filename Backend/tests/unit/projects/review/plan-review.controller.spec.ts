import { NotFoundException } from '@nestjs/common';
import { PlanReviewController } from '../../../../src/projects/controllers/plan-review.controller';

describe('PlanReviewController', () => {
  const projects = { findOne: jest.fn() };
  const results = { list: jest.fn(), add: jest.fn(), remove: jest.fn() };
  const review = { latestPending: jest.fn(), propose: jest.fn(), decide: jest.fn() };
  const research = { research: jest.fn() };
  const norms = { propose: jest.fn(), createTask: jest.fn() };
  const calibration = { calibrate: jest.fn() };
  const controller = new PlanReviewController(
    projects as never,
    results as never,
    review as never,
    research as never,
    norms as never,
    calibration as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    projects.findOne.mockResolvedValue({ _id: 'p1' });
  });

  it('pesquisa de método antes da WBS vai ao serviço com o objetivo', async () => {
    research.research.mockResolvedValue({ method: 'm', sources: [], cached: false });
    expect(await controller.planResearch('p1', { objective: 'passar no HSK' })).toEqual({
      method: 'm',
      sources: [],
      cached: false,
    });
    expect(research.research).toHaveBeenCalledWith('p1', {
      objective: 'passar no HSK',
      kind: undefined,
    });
  });

  it('calibração: confere o projeto e vai ao serviço', async () => {
    calibration.calibrate.mockResolvedValue({ verdict: 'tight' });
    expect(await controller.calibrate('p1')).toEqual({ verdict: 'tight' });
    expect(calibration.calibrate).toHaveBeenCalledWith('p1');
    projects.findOne.mockResolvedValue(null);
    await expect(controller.calibrate('x')).rejects.toThrow(NotFoundException);
  });

  it('norms: propõe o checklist e cria a tarefa com os itens aceitos', async () => {
    norms.propose.mockResolvedValue({ items: [{ item: 'Pedir visto' }] });
    norms.createTask.mockResolvedValue({ taskId: 't1', items: 1 });
    expect(await controller.normsResearch('p1')).toEqual({ items: [{ item: 'Pedir visto' }] });
    expect(await controller.normsTask('p1', { items: ['Pedir visto'] })).toEqual({
      taskId: 't1',
      items: 1,
    });
    expect(norms.createTask).toHaveBeenCalledWith('p1', { items: ['Pedir visto'] });
  });

  it('encaminha resultados e a revisão ao serviço', async () => {
    results.list.mockResolvedValue([{ title: 'S1' }]);
    review.propose.mockResolvedValue({ _id: 'r1' });
    review.decide.mockResolvedValue({ applied: ['d1'] });
    review.latestPending.mockResolvedValue(undefined);

    expect(await controller.listResults('p1')).toEqual([{ title: 'S1' }]);
    expect(await controller.propose('p1')).toEqual({ _id: 'r1' });
    expect(await controller.decide('p1', 'r1', { accepted: ['d1'], rejected: [] })).toEqual({
      applied: ['d1'],
    });
    expect(review.decide).toHaveBeenCalledWith('p1', 'r1', { accepted: ['d1'], rejected: [] });
    // sem revisão pendente, devolve null (não undefined)
    expect(await controller.pending('p1')).toBeNull();
  });

  it('projeto inexistente, 404 em todas as rotas', async () => {
    projects.findOne.mockResolvedValue(null);
    await expect(controller.listResults('x')).rejects.toThrow(NotFoundException);
    await expect(controller.addResult('x', {} as never)).rejects.toThrow(NotFoundException);
    await expect(controller.removeResult('x', 'r')).rejects.toThrow(NotFoundException);
    await expect(controller.pending('x')).rejects.toThrow(NotFoundException);
    await expect(controller.propose('x')).rejects.toThrow(NotFoundException);
    await expect(controller.decide('x', 'r', { accepted: [], rejected: [] })).rejects.toThrow(
      NotFoundException,
    );
    expect(review.propose).not.toHaveBeenCalled();
  });
});
