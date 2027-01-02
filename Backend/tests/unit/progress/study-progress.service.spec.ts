import { progressSourceCatalog } from '@src/progress/rules/progress-sources';
import { StudyProgressService } from '@src/progress/services/study-progress.service';
import type { SuggestionsService } from '@src/progress/services/suggestions.service';
import type { TaskRecord } from '@src/tasks/domain/task.types';
import type { TaskRepository } from '@src/tasks/repositories/task.repository';

describe('StudyProgressService e fonte study (Fase 18, Fatia 4, ADR-024)', () => {
  const baseSession = {
    sessionId: 'sess-1',
    trackId: 'track-1',
    trackTitle: 'Estudar Rust',
    projectId: 'proj-1',
    inProject: false,
    moduleId: 'mod-1',
    moduleTitle: 'Ownership e Borrow Checker',
    startedAt: new Date('2026-12-29T18:00:00Z'),
    endedAt: new Date('2026-12-29T18:25:00Z'),
    durationMinutes: 25,
    timedSeconds: 0,
  };

  it('expõe a fonte study pronta no catálogo de fontes de progresso', () => {
    const catalog = progressSourceCatalog({ github: false });
    const study = catalog.find((item) => item.id === 'study');
    expect(study).toBeDefined();
    expect(study?.ready).toBe(true);
    expect(study?.name).toBe('Academia dos Sábios');
  });

  it('ignora sessões quando a fonte study está desligada ou sem projeto vinculado', async () => {
    const suggestions = {
      sourceOn: jest.fn().mockResolvedValue(false),
      propose: jest.fn(),
    } as unknown as SuggestionsService;
    const tasks = { find: jest.fn() } as unknown as TaskRepository;

    const service = new StudyProgressService(suggestions, tasks);
    await service.handle('user-1', baseSession);
    await service.handle('user-1', { ...baseSession, projectId: null });

    expect(suggestions.propose).not.toHaveBeenCalled();
  });

  it('não sugere o tempo que a Academia já pôs no projeto de estudo', async () => {
    const suggestions = { sourceOn: jest.fn(), propose: jest.fn() };
    const service = new StudyProgressService(
      suggestions as unknown as SuggestionsService,
      { find: jest.fn() } as unknown as TaskRepository,
    );
    await service.handle('user-1', { ...baseSession, inProject: true });
    expect(suggestions.propose).not.toHaveBeenCalled();
  });

  it('propõe sugestão de sessão na tarefa aberta mais compatível do projeto vinculado', async () => {
    const openTasks: Partial<TaskRecord>[] = [
      { id: 'task-1', name: 'Revisar notas gerais', status: 'todo', isConcluded: false },
      { id: 'task-2', name: 'Praticar Ownership em Rust', status: 'todo', isConcluded: false },
    ];
    const suggestions = {
      sourceOn: jest.fn().mockResolvedValue(true),
      propose: jest.fn().mockResolvedValue(undefined),
    } as unknown as SuggestionsService;
    const tasks = { find: jest.fn().mockResolvedValue(openTasks) } as unknown as TaskRepository;

    const service = new StudyProgressService(suggestions, tasks);
    await service.handle('user-1', baseSession);

    expect(tasks.find).toHaveBeenCalledWith({ projectId: 'proj-1', concluded: false });
    expect(suggestions.propose).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        kind: 'session',
        source: 'study',
        evidenceKey: 'study:session:sess-1',
        taskId: 'task-2',
        confidence: 0.85,
      }),
      expect.any(Date),
    );
  });
});
