import { Types } from 'mongoose';
import { PaceService, estimateTaskHours } from '@src/projects/services/strategy/pace.service';
import { InMemoryProjectRepository } from '../../../helpers/repositories';

/** Repositório com o projeto do teste (ou vazio, sem `fields`). */
const projectsWith = (id: string, fields?: Record<string, unknown>) => {
  const projects = new InMemoryProjectRepository();
  if (fields) projects.seed({ ...fields, id });
  return projects;
};

const lean = (data: unknown) => ({
  lean: () => Promise.resolve(data),
  sort: () => ({ lean: () => Promise.resolve(data) }),
});

describe('PaceService', () => {
  const projectId = new Types.ObjectId().toHexString();

  it('estimateTaskHours: PERT → pomodoros → 1h', () => {
    expect(estimateTaskHours({ pertExpectedMinutes: 90 })).toBe(1.5);
    expect(estimateTaskHours({ pomodorosPlanned: 3 })).toBe(1.5);
    expect(estimateTaskHours({})).toBe(1);
  });

  it('monta previsão e próximos passos a partir do projeto, WBS, ondas, progresso e dependências', async () => {
    const service = new PaceService(
      projectsWith(projectId, {
        smartObjective: { weeklyHours: 10, deadline: new Date(2027, 5, 30) },
      }),
      {
        find: () =>
          lean([
            { _id: 'd', name: 'D' },
            { _id: 'p1', name: 'P1', parentId: 'd', estimatedHours: 20 },
          ]),
      } as any,
      {
        find: () =>
          lean([
            {
              waveNumber: 1,
              status: 'active',
              startDate: new Date(),
              endDate: new Date(),
              taskIds: ['t1', 't2'],
            },
          ]),
      } as any,
      { find: () => lean([]) } as any,
      {
        findByProjectId: jest.fn().mockResolvedValue([
          { id: 't1', name: 'Primeira', parentWbsNodeId: 'p1', isConcluded: false, pomodorosPlanned: 2 },
          { id: 't2', name: 'Segunda', parentWbsNodeId: 'p1', isConcluded: false, pomodorosPlanned: 2 },
        ]),
      } as any,
      { getDependencies: jest.fn().mockResolvedValue([{ taskId: 't2', dependsOnTaskId: 't1' }]) } as any,
    );

    const { forecast, nextSteps, curve } = await service.getOverview(projectId, new Date(2026, 10, 28));

    expect(forecast.remainingHours).toBe(20);
    expect(forecast.weeklyPlanned).toBe(10);
    expect(forecast.deadline).toContain('2027-06');
    expect(nextSteps.ready.map((s) => s.name)).toEqual(['Primeira']);
    expect(nextSteps.blocked[0]).toMatchObject({ name: 'Segunda', waveNumber: 1 });
    expect(Array.isArray(curve.points)).toBe(true);
  });

  it('projeto inexistente → 404', async () => {
    const service = new PaceService(
      projectsWith(projectId),
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await expect(service.getOverview(projectId)).rejects.toThrow('Projeto não encontrado');
  });
});

describe('PaceService.getDependencyMap', () => {
  const projectId = new Types.ObjectId().toHexString();

  it('monta um mapa por onda, marca a atual e agrupa tarefas sem onda', async () => {
    const service = new PaceService(
      projectsWith(projectId, {}),
      { find: () => lean([{ _id: 'p1', name: 'Vocabulário' }]) } as any,
      {
        find: () =>
          lean([
            { waveNumber: 1, status: 'completed', taskIds: ['t0'] },
            { waveNumber: 2, status: 'active', taskIds: ['t1', 't2'] },
            { waveNumber: 3, status: 'planned', taskIds: [] },
          ]),
      } as any,
      {} as any,
      {
        findByProjectId: jest.fn().mockResolvedValue([
          { id: 't0', name: 'Base', isConcluded: true },
          { id: 't1', name: 'Primeira', parentWbsNodeId: 'p1', pomodorosPlanned: 2 },
          { id: 't2', name: 'Segunda', pomodorosPlanned: 4 },
          { id: 't9', name: 'Solta' },
        ]),
      } as any,
      { getDependencies: jest.fn().mockResolvedValue([{ taskId: 't2', dependsOnTaskId: 't1' }]) } as any,
    );

    const overview = await service.getDependencyMap(projectId);

    expect(overview.waves.map((w) => w.label)).toEqual(['Onda 1', 'Onda 2', 'Fora das ondas']);
    expect(overview.defaultWave).toBe(2);
    const current = overview.waves[1];
    expect(current.isCurrent).toBe(true);
    expect(current.map.nodes[0]).toMatchObject({
      name: 'Primeira',
      packageName: 'Vocabulário',
      status: 'ready',
    });
    expect(current.map.bottlenecks[0]).toMatchObject({ name: 'Primeira', unlocksHours: 2 });
  });
});
