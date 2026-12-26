import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { DomainEventBus } from '@src/shared/events';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { ProjectRepository } from '@src/projects/repositories/project.repository';
import { busOver } from '../../../helpers/event-bus';
import { InMemoryProjectRepository, InMemoryTaskRepository } from '../../../helpers/repositories';
import { TasksWriteService } from '../../../../../src/tasks/services/workflow/write.service';
import { TasksMetricsService } from '../../../../../src/tasks/services/analysis/metrics.service';
import { TasksInputService } from '../../../../../src/tasks/services/workflow/input.service';
import { ChecklistOperationsService } from '../../../../../src/tasks/services/intelligence/checklist-operations.service';

describe('TasksWriteService', () => {
  let service: TasksWriteService;
  let tasks: InMemoryTaskRepository;
  let projects: InMemoryProjectRepository;
  let mockEventEmitter: { emit: jest.Mock };
  let mockMetricsService: {
    applyPertEstimates: jest.Mock;
    applyRtmRisk: jest.Mock;
    applyEvmMetrics: jest.Mock;
  };
  let mockTasksInputService: { validatePertInput: jest.Mock; normalizeChecklist: jest.Mock };
  let mockChecklistOperationsService: {
    generateChecklistWithHistory: jest.Mock;
    validateChecklistStructure: jest.Mock;
  };

  const validTaskId = new Types.ObjectId().toString();
  const validProjectId = new Types.ObjectId().toString();

  beforeEach(async () => {
    tasks = new InMemoryTaskRepository();
    projects = new InMemoryProjectRepository();
    projects.seed({ id: validProjectId, name: 'Project 1' });
    mockEventEmitter = { emit: jest.fn() };
    mockMetricsService = {
      applyPertEstimates: jest.fn(),
      applyRtmRisk: jest.fn(),
      applyEvmMetrics: jest.fn(),
    };
    mockTasksInputService = {
      validatePertInput: jest.fn(),
      normalizeChecklist: jest.fn().mockImplementation((chk) => chk || []),
    };
    mockChecklistOperationsService = {
      generateChecklistWithHistory: jest.fn().mockResolvedValue([{ item: 'Item 1', completed: false }]),
      validateChecklistStructure: jest.fn().mockReturnValue({ isValid: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksWriteService,
        { provide: TaskRepository, useValue: tasks },
        { provide: ProjectRepository, useValue: projects },
        { provide: DomainEventBus, useValue: busOver(mockEventEmitter) },
        { provide: TasksMetricsService, useValue: mockMetricsService },
        { provide: TasksInputService, useValue: mockTasksInputService },
        { provide: ChecklistOperationsService, useValue: mockChecklistOperationsService },
      ],
    }).compile();

    service = module.get<TasksWriteService>(TasksWriteService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createTaskCore', () => {
    it('deve criar uma tarefa e emitir evento task.created', async () => {
      const result = await service.createTaskCore({
        name: 'Minha Tarefa',
        project: validProjectId,
      });

      expect(tasks.get(result.id)).toMatchObject({ name: 'Minha Tarefa', project: validProjectId });
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.created',
        expect.objectContaining({ projectId: validProjectId }),
      );
    });

    it('aceita o projeto pelo nome e grava o id dele', async () => {
      const result = await service.createTaskCore({ name: 'Por nome', project: 'Project 1' });
      expect(result.project).toBe(validProjectId);
    });

    it('projeto que não existe é recusado', async () => {
      await expect(service.createTaskCore({ name: 'X', project: 'Projeto fantasma' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createMany', () => {
    it('deve retornar array vazio se nenhuma tarefa for enviada', async () => {
      expect(await service.createMany([])).toEqual([]);
    });

    it('deve inserir tarefas em lote e emitir evento task.bulk_created', async () => {
      const dtos = [
        { name: 'Task 1', project: validProjectId },
        { name: 'Task 2', project: validProjectId },
      ];

      const result = await service.createMany(dtos, { recalculateProjectStats: true });

      expect(result.map((t) => t.name)).toEqual(['Task 1', 'Task 2']);
      expect(tasks.all()).toHaveLength(2);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.bulk_created',
        expect.objectContaining({ projectIds: [validProjectId] }),
      );
    });

    it('com falha parcial, devolve as que entraram', async () => {
      const [ok] = tasks.seed({ name: 'Entrou' });
      jest
        .spyOn(tasks, 'createMany')
        .mockResolvedValueOnce({ inserted: [ok], error: { message: 'duplicada', failed: 1 } });
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      const result = await service.createMany([{ name: 'A' }, { name: 'B' }] as never);

      expect(result).toEqual([ok]);
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });
  });

  describe('createMicroTask', () => {
    it('deve criar micro-tarefa e gerar checklist se necessario', async () => {
      const dto = { name: 'Micro Task Test', project: validProjectId, autoGenerateChecklist: true };

      const result = await service.createMicroTask(dto);
      expect(result.checklist).toEqual([{ item: 'Item 1', completed: false, order: 0 }]);
      expect(mockTasksInputService.validatePertInput).toHaveBeenCalledWith(dto);
      expect(mockChecklistOperationsService.generateChecklistWithHistory).toHaveBeenCalled();
    });

    it('deve rejeitar checklist vazio se autoGenerateChecklist for false', async () => {
      const dto = { name: 'Micro Task Test', checklist: [], autoGenerateChecklist: false };

      await expect(service.createMicroTask(dto as never)).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('deve rejeitar ID invalido', async () => {
      await expect(service.update('invalid-id', {})).rejects.toThrow(BadRequestException);
    });

    it('deve atualizar tarefa e emitir evento task.updated', async () => {
      const oldProjectId = new Types.ObjectId().toString();
      const [newProject] = projects.seed({ name: 'Novo' });
      tasks.seed({ id: validTaskId, project: oldProjectId });

      const result = await service.update(validTaskId, { project: newProject.id });

      expect(result?.project).toBe(newProject.id);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.updated',
        expect.objectContaining({ projectId: newProject.id, oldProjectId }),
      );
    });
  });

  describe('update: campos derivados em atualização parcial', () => {
    let oldTask: ReturnType<InMemoryTaskRepository['seed']>[number];
    let update: jest.SpyInstance;

    beforeEach(() => {
      [oldTask] = tasks.seed({
        id: validTaskId,
        project: validProjectId,
        priority: 3,
        difficult: 2,
        requirementIds: ['r1'],
      });
      update = jest.spyOn(tasks, 'update');
    });

    const savedPatch = () => update.mock.calls[0][1] as Record<string, unknown>;

    it('mudar só o prazo não mexe em prêmio, experiência nem risco', async () => {
      await service.update(validTaskId, { deadline: new Date('2027-01-10T15:00:00.000Z') });

      expect(Object.keys(savedPatch())).toEqual(['deadline']);
      expect(mockMetricsService.applyRtmRisk).not.toHaveBeenCalled();
    });

    it('mudar a prioridade grava só a prioridade: prêmio e experiência saíram da tarefa (P-06)', async () => {
      await service.update(validTaskId, { priority: 4 });

      expect(savedPatch()).toEqual({ priority: 4 });
    });

    it('ignora prêmio e experiência mandados no corpo (campos antigos, a recompensa é do jogo)', async () => {
      await service.update(validTaskId, { name: 'Nova', prize: 99, experience: 99 });

      expect(savedPatch()).toEqual({ name: 'Nova' });
    });

    it('mudar os vínculos reavalia o risco levando em conta a tarefa antiga', async () => {
      await service.update(validTaskId, { journeyItemIds: ['j1'] });

      expect(mockMetricsService.applyRtmRisk).toHaveBeenCalledWith(
        expect.objectContaining({ journeyItemIds: ['j1'] }),
        oldTask,
      );
    });

    it('as métricas de valor agregado enxergam a tarefa antiga', async () => {
      await service.update(validTaskId, { deadline: new Date('2027-01-10T15:00:00.000Z') });

      expect(mockMetricsService.applyEvmMetrics).toHaveBeenCalledWith(expect.any(Object), oldTask);
    });
  });

  describe('remove', () => {
    it('deve rejeitar ID invalido', async () => {
      await expect(service.remove('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('deve lancar NotFoundException se a tarefa nao for encontrada', async () => {
      await expect(service.remove(validTaskId)).rejects.toThrow(NotFoundException);
    });

    it('deve remover tarefa e emitir evento task.deleted', async () => {
      tasks.seed({ id: validTaskId, project: validProjectId });

      expect(await service.remove(validTaskId)).toBe(true);
      expect(tasks.get(validTaskId)).toBeUndefined();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.deleted',
        expect.objectContaining({ taskId: validTaskId, projectId: validProjectId }),
      );
    });
  });
});
