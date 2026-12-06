import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ProjectsService } from '@src/projects/projects.service';
import { InMemoryProjectRepository, InMemoryTaskRepository } from '../helpers/repositories';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let projects: InMemoryProjectRepository;
  let tasks: InMemoryTaskRepository;
  let mockGanttService: { getGanttData: jest.Mock };
  let mockPertDiagramService: { getPertDiagramData: jest.Mock };
  let mockProjectStatsService: { incrementHoursWorked: jest.Mock; recalculateProjectStats: jest.Mock };

  const validProjId = new Types.ObjectId().toHexString();
  const validProjId2 = new Types.ObjectId().toHexString();

  beforeEach(() => {
    projects = new InMemoryProjectRepository();
    tasks = new InMemoryTaskRepository();
    projects.seed({ id: validProjId, name: 'Proj 1', totalHoursWorked: 10, plannedHours: 100 });
    mockGanttService = { getGanttData: jest.fn().mockResolvedValue({ tasks: [] }) };
    mockPertDiagramService = {
      getPertDiagramData: jest.fn().mockResolvedValue({ nodes: [], edges: [] }),
    };
    mockProjectStatsService = {
      incrementHoursWorked: jest.fn().mockResolvedValue({ totalHoursWorked: 2 }),
      recalculateProjectStats: jest.fn().mockResolvedValue({ _id: validProjId }),
    };

    service = new ProjectsService(
      projects,
      tasks,
      mockGanttService as never,
      mockPertDiagramService as never,
      mockProjectStatsService as never,
    );
  });

  describe('CRUD & visualization methods', () => {
    it('should create project', async () => {
      const proj = await service.create({ name: 'New Proj' });
      expect(projects.get(proj.id)?.name).toBe('New Proj');
    });

    it('should find all and find one', async () => {
      expect(await service.findAll()).toHaveLength(1);
      expect((await service.findOne(validProjId))?.name).toBe('Proj 1');
    });

    it('should throw BadRequestException on invalid ObjectId', async () => {
      await expect(service.findOne('invalid-id')).rejects.toThrow(BadRequestException);
      await expect(service.update('invalid-id', {})).rejects.toThrow(BadRequestException);
      await expect(service.remove('invalid-id')).rejects.toThrow(BadRequestException);
      await expect(service.getTasksForProject('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('should update and remove project', async () => {
      const updated = await service.update(validProjId, { name: 'Updated' });
      expect(updated?.name).toBe('Updated');

      expect(await service.remove(validProjId)).toBe(true);
      expect(projects.get(validProjId)).toBeUndefined();
    });

    it('apagar com as tarefas leva as tarefas junto', async () => {
      tasks.seed({ project: validProjId }, { project: validProjId2 });

      const result = await service.removeWithOptions(validProjId, true);

      expect(result).toEqual({ deleted: true, tasksAffected: 1 });
      expect(tasks.all().map((t) => t.project)).toEqual([validProjId2]);
    });

    it('apagar sem as tarefas deixa as tarefas sem projeto', async () => {
      const [task] = tasks.seed({ project: validProjId });

      const result = await service.removeWithOptions(validProjId, false);

      expect(result).toEqual({ deleted: true, tasksAffected: 1 });
      expect(tasks.get(task.id)?.project).toBeUndefined();
    });

    it('should handle project not found when removing with options', async () => {
      const res = await service.removeWithOptions(new Types.ObjectId().toHexString(), true);
      expect(res).toEqual({ deleted: false, tasksAffected: 0 });
    });

    it('should increment hours worked or throw if not found', async () => {
      expect(await service.incrementHoursWorked(validProjId, 2)).toBeDefined();
      expect(mockProjectStatsService.incrementHoursWorked).toHaveBeenCalledWith(validProjId, 2);

      mockProjectStatsService.incrementHoursWorked.mockRejectedValueOnce(new NotFoundException());
      await expect(service.incrementHoursWorked(validProjId, 2)).rejects.toThrow(NotFoundException);
    });

    it('lista as tarefas e as micro-tarefas do projeto', async () => {
      tasks.seed(
        { name: 'B', project: validProjId, status: 'todo', kanbanOrder: 2 },
        { name: 'A', project: validProjId, status: 'todo', kanbanOrder: 1 },
        { name: 'Feita', project: validProjId, status: 'done', kanbanOrder: 0 },
        { name: 'Outra', project: validProjId2, status: 'todo' },
      );

      expect(await service.getTasksForProject(validProjId)).toHaveLength(3);
      expect((await service.getMicroTasks(validProjId, 'todo')).map((t) => t.name)).toEqual(['A', 'B']);
    });

    it('mover a tarefa troca o vínculo e recalcula os dois projetos', async () => {
      projects.seed({ id: validProjId2, name: 'Proj 2' });
      await projects.linkTask(validProjId, 't1');

      await service.moveTaskToProject('t1', validProjId, validProjId2);

      expect(projects.get(validProjId)?.tasks).toEqual([]);
      expect(projects.get(validProjId2)?.tasks).toEqual(['t1']);
      expect(mockProjectStatsService.recalculateProjectStats).toHaveBeenCalledTimes(2);
    });

    it('should delegate visualization and stats methods', async () => {
      await service.getGanttData(validProjId);
      expect(mockGanttService.getGanttData).toHaveBeenCalled();

      await service.getPertDiagramData(validProjId);
      expect(mockPertDiagramService.getPertDiagramData).toHaveBeenCalled();

      await service.recalculateProjectStats(validProjId);
      expect(mockProjectStatsService.recalculateProjectStats).toHaveBeenCalled();
    });
  });

  describe('projeto Cotidiano (tarefas avulsas)', () => {
    it('cria o projeto padrão uma única vez (por kind) sem prazo de verdade', async () => {
      const findOrCreate = jest.spyOn(projects, 'findOrCreate');

      const first = await service.ensureRoutineProject();
      const second = await service.ensureRoutineProject();

      expect(second.id).toBe(first.id);
      expect(projects.all().filter((p) => p.kind === 'routine')).toHaveLength(1);
      const [criteria, draft] = findOrCreate.mock.calls[0];
      expect(criteria).toEqual({ kind: 'routine' });
      expect(draft).toMatchObject({ kind: 'routine', name: 'Cotidiano', plannedHours: 0 });
      // o prazo fica a ~100 anos: nunca aparece como atrasado nem entra nas contas de ritmo
      const years = ((draft.deadline as Date).getTime() - Date.now()) / (365 * 24 * 3600 * 1000);
      expect(years).toBeGreaterThan(90);
    });

    it('não deixa apagar o projeto Cotidiano', async () => {
      const [routine] = projects.seed({ kind: 'routine', name: 'Cotidiano' });
      tasks.seed({ project: routine.id });

      await expect(service.removeWithOptions(routine.id, true)).rejects.toThrow(BadRequestException);
      expect(projects.get(routine.id)).toBeDefined();
      expect(tasks.all()).toHaveLength(1);
    });
  });
});
