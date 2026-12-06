import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { DomainEventBus } from '@src/shared/events';
import { busOver } from '../../../helpers/event-bus';
import { InMemoryTaskRepository } from '../../../helpers/repositories';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { TasksRecurringService } from '../../../../../src/tasks/services/workflow/recurring.service';
import { TasksWriteService } from '../../../../../src/tasks/services/workflow/write.service';
import { CreateMicroTaskDto } from '../../../../../src/tasks/dto/task/create-micro-task.dto';

describe('TasksRecurringService', () => {
  let service: TasksRecurringService;
  let tasks: InMemoryTaskRepository;
  let mockEventEmitter: {
    emit: jest.Mock;
  };
  let mockTasksWriteService: {
    createMicroTask: jest.Mock;
    createTaskCore: jest.Mock;
  };

  const validParentId = new Types.ObjectId().toString();
  const validProjectId = new Types.ObjectId().toString();

  beforeEach(async () => {
    tasks = new InMemoryTaskRepository();

    mockEventEmitter = {
      emit: jest.fn(),
    };

    mockTasksWriteService = {
      createMicroTask: jest.fn(),
      createTaskCore: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksRecurringService,
        { provide: TaskRepository, useValue: tasks },
        { provide: DomainEventBus, useValue: busOver(mockEventEmitter) },
        { provide: TasksWriteService, useValue: mockTasksWriteService },
      ],
    }).compile();

    service = module.get<TasksRecurringService>(TasksRecurringService);
  });

  describe('Utility Methods', () => {
    it('deve normalizar a regra de recorrencia', () => {
      const rule = { frequency: 'daily', interval: 2 };
      const normalized = service.normalizeRecurringRule(rule);
      expect(normalized).toBeDefined();
      expect(normalized.frequency).toBe('daily');
    });

    it('deve calcular a proxima data recorrente', () => {
      const baseDate = new Date('2026-05-01');
      const rule = { frequency: 'daily', interval: 1 };
      const nextDate = service.calculateNextRecurringDate(baseDate, rule);
      expect(nextDate).toBeDefined();
    });

    it('deve calcular a primeira data recorrente', () => {
      const startDate = new Date('2026-05-01');
      const rule = { frequency: 'weekly', interval: 1, daysOfWeek: [1] };
      const firstDate = service.calculateFirstRecurringDate(startDate, rule);
      expect(firstDate).toBeDefined();
    });
  });

  describe('findRecurringSeries', () => {
    it('deve rejeitar ID invalido', async () => {
      await expect(service.findRecurringSeries('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('deve retornar tarefas pertencentes a serie', async () => {
      const series = tasks.seed({ id: validParentId }, { parentRecurringId: validParentId });
      tasks.seed({ parentRecurringId: new Types.ObjectId().toString() });

      const result = await service.findRecurringSeries(validParentId);
      expect(result.map((t) => t.id).sort()).toEqual(series.map((t) => t.id).sort());
    });
  });

  describe('deleteRecurringSeries', () => {
    it('deve deletar tarefas da serie e recalcular estatisticas dos projetos afetados', async () => {
      tasks.seed(
        { id: validParentId, project: validProjectId },
        { parentRecurringId: validParentId, project: validProjectId },
        { name: 'Outra', project: validProjectId },
      );

      const result = await service.deleteRecurringSeries(validParentId);
      expect(result.deletedCount).toBe(2);
      expect(tasks.all().map((t) => t.name)).toEqual(['Outra']);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.deleted',
        expect.objectContaining({ projectId: validProjectId }),
      );
    });
  });

  describe('createRecurringTemplate', () => {
    it('deve chamar createMicroTask com payload normalizado', async () => {
      const dto: Partial<CreateMicroTaskDto> = {
        name: 'Template Task',
        recurringRule: { frequency: 'daily', interval: 1 },
      };

      const mockTemplate = { _id: 'template-id', ...dto };
      mockTasksWriteService.createMicroTask.mockResolvedValue(mockTemplate);

      const result = await service.createRecurringTemplate(dto as CreateMicroTaskDto);
      expect(result).toBe(mockTemplate);
      expect(mockTasksWriteService.createMicroTask).toHaveBeenCalledWith(
        expect.objectContaining({
          isRecurringInstance: false,
          recurringState: 'pending',
        }),
      );
    });
  });

  describe('createRecurringMicroTask', () => {
    it('deve criar template e a primeira ocorrencia', async () => {
      const dto: Partial<CreateMicroTaskDto> = {
        name: 'Micro Task Recorrente',
        deadline: new Date('2026-05-01'),
        recurringRule: { frequency: 'daily', interval: 1 },
      };

      const mockTemplate = { _id: 'template-id', ...dto, createdAt: new Date() };
      const mockFirstOccurrence = { _id: 'occurrence-1', ...dto };

      mockTasksWriteService.createMicroTask.mockResolvedValue(mockTemplate);
      mockTasksWriteService.createTaskCore.mockResolvedValue(mockFirstOccurrence);

      const result = await service.createRecurringMicroTask(dto as CreateMicroTaskDto);
      expect(result).toBe(mockFirstOccurrence);
    });
  });

  describe('updateRecurringRule', () => {
    it('deve rejeitar ID invalido', async () => {
      await expect(
        service.updateRecurringRule('invalid-id', { frequency: 'daily', interval: 1 } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve atualizar regra e retornar tarefa', async () => {
      tasks.seed({ id: validParentId, recurringRule: { frequency: 'weekly', interval: 2 } });

      const result = await service.updateRecurringRule(validParentId, {
        frequency: 'daily',
        interval: 1,
      });
      expect(result.recurringRule).toMatchObject({ frequency: 'daily', interval: 1 });
      expect(tasks.get(validParentId)?.recurringRule).toMatchObject({ frequency: 'daily', interval: 1 });
    });

    it('deve lancar NotFoundException se tarefa nao for encontrada', async () => {
      await expect(
        service.updateRecurringRule(validParentId, { frequency: 'daily', interval: 1 } as any),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('generateNextOccurrence', () => {
    it('deve buscar tarefa por ID e gerar proxima ocorrencia', async () => {
      tasks.seed({
        id: validParentId,
        deadline: new Date('2026-05-01'),
        recurringRule: { frequency: 'daily', interval: 1 },
      });

      const mockNextOccurrence = { _id: 'next-id' };
      mockTasksWriteService.createTaskCore.mockResolvedValue(mockNextOccurrence);

      const result = await service.generateNextOccurrence(validParentId);
      expect(result).toBe(mockNextOccurrence);
    });

    it('deve lancar NotFoundException se tarefa nao for encontrada por ID', async () => {
      await expect(service.generateNextOccurrence(validParentId)).rejects.toThrow(NotFoundException);
    });

    it('deve retornar null se tarefa nao possuir recurringRule', async () => {
      const taskWithoutRule = { _id: validParentId, name: 'Task' } as any;
      const result = await service.generateNextOccurrence(taskWithoutRule);
      expect(result).toBeNull();
    });

    it('deve retornar null se calculateNextRecurringDate retornar null', async () => {
      const futureEndDate = new Date(Date.now() + 86400000);
      const taskWithExpiredRule = {
        _id: validParentId,
        deadline: futureEndDate,
        recurringRule: { frequency: 'daily', interval: 1, endDate: futureEndDate },
      } as any;

      const result = await service.generateNextOccurrence(taskWithExpiredRule);
      expect(result).toBeNull();
    });

    it('deve aceitar TaskDocument diretamente em vez de ID string', async () => {
      const taskDoc = {
        _id: validParentId,
        deadline: new Date('2026-05-01'),
        recurringRule: { frequency: 'daily', interval: 1 },
      } as any;

      mockTasksWriteService.createTaskCore.mockResolvedValueOnce({ _id: 'next-occ' });
      const result = await service.generateNextOccurrence(taskDoc);
      expect(result).toEqual({ _id: 'next-occ' });
    });

    it('deve lancar BadRequestException quando o repositório ou tasksWriteService forem ausentes', async () => {
      const uninitializedService = new TasksRecurringService(null as any, null as any, null as any);

      await expect(uninitializedService.findRecurringSeries(validParentId)).rejects.toThrow(
        'TasksRecurringService não está inicializado com o repositório',
      );
      await expect(uninitializedService.deleteRecurringSeries(validParentId)).rejects.toThrow(
        'TasksRecurringService não está inicializado com o repositório',
      );
      await expect(
        uninitializedService.updateRecurringRule(validParentId, { frequency: 'daily', interval: 1 }),
      ).rejects.toThrow('TasksRecurringService não está inicializado com o repositório');
      await expect(
        uninitializedService.createRecurringTemplate({
          name: 'T',
          recurringRule: { frequency: 'daily', interval: 1 },
        } as any),
      ).rejects.toThrow('TasksRecurringService não está inicializado com tasksWriteService');
    });
  });
});
