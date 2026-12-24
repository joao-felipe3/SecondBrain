import { NotFoundException } from '@nestjs/common';
import { DependencyCleanupListener } from '@src/tasks/listeners/dependency-cleanup.listener';
import { TaskImpactService } from '@src/tasks/services/dependencies/task-impact.service';
import { TaskDeletedEvent } from '@src/shared/events';

interface Row {
  id: string;
  name: string;
  isConcluded?: boolean;
  status?: string;
  parentTaskId?: string;
  deadline?: Date;
}

describe('TaskImpactService (Fase 2, requisito 12)', () => {
  let rows: Row[];
  let links: Array<{ taskId: string; dependsOnTaskId: string }>;
  let model: { find: jest.Mock; deleteMany: jest.Mock };
  let service: TaskImpactService;
  let keepTrashedLinks: jest.Mock;

  beforeEach(() => {
    rows = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B', deadline: new Date('2026-12-24T12:00:00Z') },
      { id: 'c', name: 'C' },
      { id: 'd', name: 'D' },
    ];
    // a ← b ← c ← d
    links = [
      { taskId: 'b', dependsOnTaskId: 'a' },
      { taskId: 'c', dependsOnTaskId: 'b' },
      { taskId: 'd', dependsOnTaskId: 'c' },
    ];
    keepTrashedLinks = jest.fn(() => Promise.resolve(true));
    const repository = {
      keepTrashedLinks,
      findById: (id: string) => Promise.resolve(rows.find((r) => r.id === id) ?? null),
      find: ({ ids, parentTaskId }: { ids?: string[]; parentTaskId?: string }) =>
        Promise.resolve(
          rows.filter((r) => (ids ? ids.includes(r.id) : r.parentTaskId === parentTaskId)),
        ),
    };
    model = {
      find: jest.fn(({ dependsOnTaskId }: { dependsOnTaskId: { $in: string[] } }) => ({
        lean: () => ({
          exec: () =>
            Promise.resolve(links.filter((l) => dependsOnTaskId.$in.includes(l.dependsOnTaskId))),
        }),
      })),
      deleteMany: jest.fn(() => ({ exec: () => Promise.resolve({ deletedCount: 2 }) })),
    };
    service = new TaskImpactService(repository as never, model as never);
  });

  it('lista quem depende direta e indiretamente', async () => {
    const { dependents } = await service.describe('a');
    expect(dependents.map((d) => [d.id, d.direct])).toEqual([
      ['b', true],
      ['c', false],
      ['d', false],
    ]);
    expect(dependents[0].deadline).toEqual(new Date('2026-12-24T12:00:00Z'));
  });

  it('para na tarefa concluída', async () => {
    rows[2].isConcluded = true;
    expect((await service.describe('a')).dependents.map((d) => d.id)).toEqual(['b']);
  });

  it('um ciclo não prende a busca nem lista a própria tarefa', async () => {
    links.push({ taskId: 'a', dependsOnTaskId: 'd' });
    expect((await service.describe('a')).dependents.map((d) => d.id)).toEqual(['b', 'c', 'd']);
  });

  it('traz as subtarefas em aberto', async () => {
    rows.push(
      { id: 's1', name: 'Sub 1', parentTaskId: 'a' },
      { id: 's2', name: 'Sub 2', parentTaskId: 'a', status: 'done' },
    );
    expect((await service.describe('a')).subtasks).toEqual([{ id: 's1', name: 'Sub 1' }]);
  });

  it('tarefa inexistente: 404', async () => {
    await expect(service.describe('x')).rejects.toThrow(NotFoundException);
  });

  it('ao excluir, as dependências que citam a tarefa vão com ela para a lixeira', async () => {
    model.find.mockReturnValue({ lean: () => ({ exec: () => Promise.resolve(links.slice(0, 2)) }) });
    await new DependencyCleanupListener(service).onTaskDeleted(new TaskDeletedEvent('b', 'p1'));
    expect(model.deleteMany).toHaveBeenCalledWith({
      $or: [{ taskId: 'b' }, { dependsOnTaskId: 'b' }],
    });
    expect(keepTrashedLinks).toHaveBeenCalledWith('b', links.slice(0, 2));
  });
});
