import { Types } from 'mongoose';
import { PaceService, estimateTaskHours } from '@src/projects/services/strategy/pace.service';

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
      {
        findById: () => lean({ smartObjective: { weeklyHours: 10, deadline: new Date(2027, 5, 30) } }),
      } as any,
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

    const { forecast, nextSteps } = await service.getOverview(projectId, new Date(2026, 10, 28));

    expect(forecast.remainingHours).toBe(20);
    expect(forecast.weeklyPlanned).toBe(10);
    expect(forecast.deadline).toContain('2027-06');
    expect(nextSteps.ready.map((s) => s.name)).toEqual(['Primeira']);
    expect(nextSteps.blocked[0]).toMatchObject({ name: 'Segunda', waveNumber: 1 });
  });

  it('projeto inexistente → 404', async () => {
    const service = new PaceService(
      { findById: () => lean(null) } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    await expect(service.getOverview(projectId)).rejects.toThrow('Projeto não encontrado');
  });
});
