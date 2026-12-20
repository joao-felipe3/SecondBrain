import { ZeigarnikService } from '@src/tasks/services/cognitive';
import { SETTINGS_DEFAULTS } from '@src/settings/settings.defaults';

describe('ZeigarnikService', () => {
  const makeService = (tasks: any[], settingsOverrides: Record<string, unknown> = {}) => {
    const taskRepository = {
      find: jest.fn().mockResolvedValue(tasks),
    } as any;
    const settingsService = {
      getSettings: jest.fn().mockResolvedValue({
        ...SETTINGS_DEFAULTS,
        ...settingsOverrides,
      }),
      dismissSuggestion: jest.fn().mockResolvedValue(new Date('2026-12-16T00:00:00Z')),
    } as any;
    return {
      service: new ZeigarnikService(taskRepository, settingsService),
      taskRepository,
      settingsService,
    };
  };

  it('destaca tarefas em andamento, adiadas e com checklist parcial, elegendo nextStep', async () => {
    const { service } = makeService([
      {
        id: 't-todo',
        name: 'Planejar rota',
        status: 'todo',
        priority: 2,
        postponeCount: 0,
        checklist: [],
        deadline: new Date('2026-12-20T12:00:00Z'),
        isRecurringInstance: false,
        recurringState: 'pending',
        isConcluded: false,
        late: false,
      },
      {
        id: 't-doing',
        name: 'Escrever capítulo 1',
        status: 'doing',
        priority: 3,
        postponeCount: 0,
        checklist: [
          { item: 'Rascunho', completed: true, order: 0 },
          { item: 'Revisão', completed: false, order: 1 },
        ],
        deadline: new Date('2026-12-16T12:00:00Z'),
        isRecurringInstance: false,
        recurringState: 'pending',
        isConcluded: false,
        late: false,
      },
      {
        id: 't-postponed',
        name: 'Enviar relatório',
        status: 'todo',
        priority: 1,
        postponeCount: 2,
        checklist: [],
        deadline: new Date('2026-12-18T12:00:00Z'),
        isRecurringInstance: false,
        recurringState: 'pending',
        isConcluded: false,
        late: false,
      },
    ]);

    const res = await service.getCognitiveSummary('user-1');

    expect(res.visibleLimit).toBe(7);
    expect(res.zeigarnikItems.map((i) => i.taskId)).toEqual(['t-doing', 't-postponed']);
    expect(res.nextStep?.taskId).toBe('t-doing');
    expect(res.nextStep?.reason).toBe('Em andamento');
  });

  it('aplica chunking progressivo quando projeto excede chunkingThreshold', async () => {
    const tasks = Array.from({ length: 8 }, (_, idx) => ({
      id: `t-${idx}`,
      name: `Passo ${idx}`,
      status: 'todo',
      priority: 1,
      project: 'proj-1',
      waveId: idx < 4 ? 'onda-1' : 'onda-2',
      checklist: [],
      deadline: new Date('2026-12-20T12:00:00Z'),
      isRecurringInstance: false,
      recurringState: 'pending',
      isConcluded: false,
      late: false,
    }));

    const { service } = makeService(tasks, { chunkingThreshold: 7 });
    const res = await service.getCognitiveSummary('user-1');

    expect(res.projectChunks).toHaveLength(1);
    expect(res.projectChunks[0].totalTasks).toBe(8);
    expect(res.projectChunks[0].chunks).toHaveLength(2);
  });

  it('encaminha dismissSuggestion para SettingsService', async () => {
    const { service, settingsService } = makeService([]);
    const result = await service.dismissSuggestion('user-1', 'zeigarnik-banner', 12);
    expect(settingsService.dismissSuggestion).toHaveBeenCalledWith('user-1', 'zeigarnik-banner', 12);
    expect(result.key).toBe('zeigarnik-banner');
  });
});
