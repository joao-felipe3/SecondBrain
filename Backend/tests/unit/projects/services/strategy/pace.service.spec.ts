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

  it('projeto de estudo sem WBS: cada tarefa conta, com as horas e as revisões da Academia', async () => {
    const service = new PaceService(
      projectsWith(projectId, { deadline: new Date(2027, 5, 30) }),
      { find: () => lean([]) } as any,
      { find: () => lean([]) } as any,
      { find: () => lean([]) } as any,
      {
        findByProjectId: jest.fn().mockResolvedValue([
          { id: 't1', name: 'Capítulo 1', isConcluded: true, pomodorosPlanned: 4 },
          { id: 't2', name: 'Capítulo 2', isConcluded: false, pomodorosPlanned: 4 },
        ]),
      } as any,
      { getDependencies: jest.fn().mockResolvedValue([]) } as any,
    );
    const now = new Date(2026, 10, 28);
    expect((await service.getOverview(projectId, now)).forecast.status).toBe('no_plan');

    service.useStudyLoads(async () => new Map([[projectId, { weeklyHours: 7, reviewWeekly: 1 }]]));
    expect((await service.getOverview(projectId, now)).forecast).toMatchObject({
      totalHours: 4,
      remainingHours: 2,
      weeklyPlanned: 7,
      reviewWeekly: 1,
    });

    // sem a Academia, a previsão sai como a de qualquer projeto
    service.useStudyLoads(() => Promise.reject(new Error('fora do ar')));
    expect((await service.getOverview(projectId, now)).forecast.status).toBe('no_plan');
  });

  it('vários projetos numa leva: cada um sai igual ao pedido sozinho, com uma consulta por coleção', async () => {
    const other = new Types.ObjectId().toHexString();
    const now = new Date(2026, 10, 28);
    const projects = new InMemoryProjectRepository();
    projects.seed(
      { id: projectId, smartObjective: { weeklyHours: 10, deadline: new Date(2027, 5, 30) } },
      { id: other, smartObjective: { weeklyHours: 4 } },
    );
    const rowsOf = (rows: Array<Record<string, any>>) =>
      jest.fn(({ projectId: asked }: { projectId: any }) => {
        const ids = (asked.$in ?? [asked]).map(String);
        return lean(rows.filter((row) => ids.includes(String(row.projectId))));
      });
    const wave = (id: string, waveNumber: number, taskIds: string[]) => ({
      projectId: new Types.ObjectId(id),
      waveNumber,
      status: 'active',
      startDate: now,
      endDate: now,
      taskIds,
    });
    const nodes = rowsOf([
      { _id: 'p1', projectId, name: 'P1', estimatedHours: 20 },
      { _id: 'p2', projectId: other, name: 'P2', estimatedHours: 7 },
    ]);
    const waves = rowsOf([wave(projectId, 1, ['t1', 't2']), wave(other, 3, ['t3'])]);
    const progress = rowsOf([
      { projectId: new Types.ObjectId(other), date: new Date(2026, 10, 20), completedHours: 3 },
    ]);
    const tasks = [
      { id: 't1', project: projectId, name: 'Primeira', parentWbsNodeId: 'p1', pomodorosPlanned: 2 },
      { id: 't2', project: projectId, name: 'Segunda', parentWbsNodeId: 'p1', pomodorosPlanned: 2 },
      { id: 't3', project: other, name: 'Terceira', parentWbsNodeId: 'p2', pomodorosPlanned: 4 },
    ];
    const deps = [{ projectId, taskId: 't2', dependsOnTaskId: 't1' }];
    const service = new PaceService(
      projects,
      { find: nodes } as any,
      { find: waves } as any,
      { find: progress } as any,
      {
        findByProjectId: async (id: string) => tasks.filter((t) => t.project === id),
        findByProjectIds: async (ids: string[]) => tasks.filter((t) => ids.includes(t.project)),
      } as any,
      {
        getDependencies: async (id: string) => deps.filter((d) => d.projectId === id),
        getDependenciesOf: async (ids: string[]) => deps.filter((d) => ids.includes(d.projectId)),
      } as any,
    );

    const together = await service.getOverviews(await projects.find(), now);
    for (const find of [nodes, waves, progress]) expect(find).toHaveBeenCalledTimes(1);
    expect(together).toEqual([
      await service.getOverview(projectId, now),
      await service.getOverview(other, now),
    ]);
    expect(together.map((o) => o?.forecast.remainingHours)).toEqual([20, expect.any(Number)]);
    expect(together[1]?.nextSteps.ready.map((s) => s.name)).toEqual(['Terceira']);
    expect(await service.getOverviews([], now)).toEqual([]);
  });

  it('um projeto com dado quebrado vem nulo e não esconde os outros', async () => {
    const broken = new Types.ObjectId().toHexString();
    const projects = new InMemoryProjectRepository();
    projects.seed({ id: broken }, { id: projectId });
    const none = { find: () => lean([]) } as any;
    const service = new PaceService(
      projects,
      none,
      { find: () => lean([{ projectId: broken, taskIds: 7, status: 'active' }]) } as any,
      none,
      { findByProjectIds: async () => [] } as any,
      { getDependenciesOf: async () => [] } as any,
    );
    jest.spyOn((service as any).logger, 'warn').mockImplementation();
    const [first, second] = await service.getOverviews(await projects.find());
    expect(first).toBeNull();
    expect(second).not.toBeNull();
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
