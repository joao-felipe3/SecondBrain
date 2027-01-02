import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { DomainEventBus } from '@src/shared/events';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { busOver } from '../../../helpers/event-bus';
import { InMemoryTaskRepository } from '../../../helpers/repositories';
import { TasksCompletionService } from '../../../../../src/tasks/services/workflow/completion.service';
import { TasksMetricsService } from '../../../../../src/tasks/services/analysis/metrics.service';
import { DeviationDetectionService, AlertsService } from '../../../../../src/tasks/services/monitoring';
import { TasksRecurringService } from '../../../../../src/tasks/services/workflow/recurring.service';

describe('TasksCompletionService', () => {
  let service: TasksCompletionService;
  let tasks: InMemoryTaskRepository;
  let mockEventEmitter: { emit: jest.Mock; emitAsync: jest.Mock };
  let mockMetricsService: { applyEvmMetrics: jest.Mock };
  let mockDeviationDetectionService: { generateDeviationAlert: jest.Mock };
  let mockAlertsService: { upsertForTask: jest.Mock };
  let mockTasksRecurringService: { generateNextOccurrence: jest.Mock };

  const validTaskId = new Types.ObjectId().toString();
  const validProjectId = new Types.ObjectId().toString();

  beforeEach(async () => {
    tasks = new InMemoryTaskRepository();
    mockEventEmitter = { emit: jest.fn(), emitAsync: jest.fn().mockResolvedValue([]) };
    mockMetricsService = { applyEvmMetrics: jest.fn() };
    mockDeviationDetectionService = { generateDeviationAlert: jest.fn().mockResolvedValue(null) };
    mockAlertsService = { upsertForTask: jest.fn().mockResolvedValue({ _id: 'alert-1' }) };
    mockTasksRecurringService = { generateNextOccurrence: jest.fn().mockResolvedValue(null) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksCompletionService,
        { provide: TaskRepository, useValue: tasks },
        { provide: DomainEventBus, useValue: busOver(mockEventEmitter) },
        { provide: TasksMetricsService, useValue: mockMetricsService },
        { provide: DeviationDetectionService, useValue: mockDeviationDetectionService },
        { provide: AlertsService, useValue: mockAlertsService },
        { provide: TasksRecurringService, useValue: mockTasksRecurringService },
      ],
    }).compile();

    service = module.get<TasksCompletionService>(TasksCompletionService);
  });

  describe('reopen', () => {
    it('devolve a tarefa ao mural com o que ela rendeu, e avisa', async () => {
      tasks.seed({
        id: validTaskId,
        isConcluded: true,
        status: 'done',
        pomodorosDid: 4,
        pomodorosPlanned: 4,
        project: validProjectId,
      });

      await service.reopen(validTaskId);

      expect(tasks.get(validTaskId)).toMatchObject({
        isConcluded: false,
        status: 'doing',
        pomodorosDid: 4,
      });
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.reopened',
        expect.objectContaining({ projectId: validProjectId }),
      );
    });

    it('não mexe na aberta e recusa a que se repete', async () => {
      const [open] = tasks.seed({ id: validTaskId, status: 'todo' });
      expect(await service.reopen(validTaskId)).toEqual(open);

      const habit = new Types.ObjectId().toString();
      tasks.seed({ id: habit, isConcluded: true, parentRecurringId: validTaskId });
      await expect(service.reopen(habit)).rejects.toThrow('não pode ser reaberta');
      expect(mockEventEmitter.emit).not.toHaveBeenCalled();
    });
  });

  describe('markAsConcluded', () => {
    it('deve rejeitar ID invalido', async () => {
      await expect(service.markAsConcluded('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('deve lancar NotFoundException se tarefa nao for encontrada', async () => {
      await expect(service.markAsConcluded(validTaskId)).rejects.toThrow(NotFoundException);
    });

    it('deve retornar tarefa inalterada se ja estiver concluida', async () => {
      const [task] = tasks.seed({ id: validTaskId, isConcluded: true, status: 'done' });

      const result = await service.markAsConcluded(validTaskId);
      expect(result).toEqual(task);
      expect(mockEventEmitter.emitAsync).not.toHaveBeenCalled();
    });

    it('com passo aberto no checklist, recusa e não muda nada', async () => {
      const checklist = [
        { item: 'Feito', completed: true, order: 0 },
        { item: 'Aberto', completed: false, order: 1 },
      ];
      const [task] = tasks.seed({ id: validTaskId, status: 'doing', checklist });

      await expect(service.markAsConcluded(validTaskId)).rejects.toThrow(
        'Checklist incompleto: 1/2 (50%)',
      );
      expect(tasks.get(validTaskId)).toEqual(task);
      expect(mockEventEmitter.emitAsync).not.toHaveBeenCalled();
    });

    it('deve marcar tarefa como concluida, levar para o fim de "done" e avisar', async () => {
      tasks.seed(
        { id: validTaskId, pomodorosDid: 1, pomodorosPlanned: 4, project: validProjectId },
        { project: validProjectId, status: 'done', isConcluded: true, kanbanOrder: 2 },
      );

      const result = await service.markAsConcluded(validTaskId);

      expect(result).toMatchObject({
        isConcluded: true,
        pomodorosDid: 4,
        status: 'done',
        kanbanOrder: 3,
      });
      // gravado de verdade, não só devolvido
      expect(tasks.get(validTaskId)).toMatchObject({ isConcluded: true, status: 'done' });
      // espera os ouvintes síncronos (o do hábito) antes de responder
      expect(mockEventEmitter.emitAsync).toHaveBeenCalledWith(
        'task.completed',
        expect.objectContaining({ projectId: validProjectId, remainingHours: 1.5 }),
      );
      // o alerta de desvio saiu da conclusão: é do `DeviationAlertListener`, depois da resposta
      expect(mockDeviationDetectionService.generateDeviationAlert).not.toHaveBeenCalled();
    });

    it('o EVM recalculado é gravado junto', async () => {
      tasks.seed({ id: validTaskId, pomodorosPlanned: 2 });
      mockMetricsService.applyEvmMetrics.mockImplementation((target: Record<string, unknown>) => {
        target.evmProgress = 1;
      });

      await service.markAsConcluded(validTaskId);

      expect(tasks.get(validTaskId)?.evmProgress).toBe(1);
    });
  });

  describe('incrementPomodorosDid', () => {
    it('deve incrementar contagem de pomodoros e salvar', async () => {
      tasks.seed({ id: validTaskId, pomodorosDid: 2, project: validProjectId });

      const result = await service.incrementPomodorosDid(validTaskId);

      expect(result.pomodorosDid).toBe(3);
      expect(tasks.get(validTaskId)?.pomodorosDid).toBe(3);
      expect(mockMetricsService.applyEvmMetrics).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.progress_updated',
        expect.objectContaining({ projectId: validProjectId, hoursDelta: 0.5 }),
      );
    });
  });

  describe('incrementPomodorosDid reenviado', () => {
    it('com a mesma operação, soma uma vez só', async () => {
      tasks.seed({ id: validTaskId, pomodorosDid: 2 });

      await service.incrementPomodorosDid(validTaskId, 'operacao-1');
      const again = await service.incrementPomodorosDid(validTaskId, 'operacao-1');
      await service.incrementPomodorosDid(validTaskId, 'operacao-2');

      expect(again.pomodorosDid).toBe(3);
      expect(tasks.get(validTaskId)?.pomodorosDid).toBe(4);
    });

    it('se a gravação falha, o reenvio ainda soma', async () => {
      tasks.seed({ id: validTaskId, pomodorosDid: 2 });
      jest.spyOn(tasks, 'update').mockRejectedValueOnce(new Error('banco fora'));

      await expect(service.incrementPomodorosDid(validTaskId, 'operacao-1')).rejects.toThrow();
      await service.incrementPomodorosDid(validTaskId, 'operacao-1');

      expect(tasks.get(validTaskId)?.pomodorosDid).toBe(3);
    });
  });

  describe('handleTaskCompletion', () => {
    it('deve retornar null se a tarefa nao existir', async () => {
      expect(await service.handleTaskCompletion(validTaskId)).toBeNull();
    });

    it('deve marcar a ocorrência e agendar a próxima se a tarefa tiver regra recorrente', async () => {
      const [task] = tasks.seed({
        id: validTaskId,
        recurringRule: { frequency: 'daily', interval: 1 },
      });

      const result = await service.handleTaskCompletion(validTaskId);

      expect(result).toEqual(task);
      expect(tasks.get(validTaskId)?.recurringState).toBe('completed');
      expect(mockTasksRecurringService.generateNextOccurrence).toHaveBeenCalledWith(task);
    });
  });

  describe('handleTaskSkipped', () => {
    it('deve atualizar estado para skipped e deixar a próxima ocorrência com o ouvinte', async () => {
      tasks.seed({ id: validTaskId, recurringRule: { frequency: 'daily', interval: 1 } });

      const result = await service.handleTaskSkipped(validTaskId);

      expect(result).toMatchObject({ recurringState: 'skipped', isConcluded: true, status: 'done' });
      // agendar a próxima é do `RecurringHabitListener`, que o `publishAndWait` espera
      expect(mockTasksRecurringService.generateNextOccurrence).not.toHaveBeenCalled();
      expect(mockEventEmitter.emitAsync).toHaveBeenCalledWith(
        'task.recurring_skipped',
        expect.objectContaining({
          task: expect.objectContaining({ _id: validTaskId, recurringState: 'skipped' }),
        }),
      );
    });

    it('ocorrência já concluída: não muda nada nem avisa de novo', async () => {
      tasks.seed({ id: validTaskId, isConcluded: true, recurringState: 'completed' });

      const result = await service.handleTaskSkipped(validTaskId);

      expect(result.recurringState).toBe('completed');
      expect(mockEventEmitter.emitAsync).not.toHaveBeenCalled();
    });

    it('scheduleNextOccurrenceOf agenda a ocorrência seguinte do hábito', async () => {
      tasks.seed({ id: validTaskId, recurringRule: { frequency: 'daily', interval: 1 } });

      await service.scheduleNextOccurrenceOf(validTaskId);

      expect(mockTasksRecurringService.generateNextOccurrence).toHaveBeenCalledWith(
        expect.objectContaining({ id: validTaskId }),
      );
    });

    it('deve lancar NotFoundException se a tarefa sumir no meio', async () => {
      tasks.seed({ id: validTaskId });
      jest.spyOn(tasks, 'update').mockResolvedValueOnce(null);

      await expect(service.handleTaskSkipped(validTaskId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('handleTaskDeferred', () => {
    it('deve lancar BadRequestException para nova data invalida', async () => {
      await expect(service.handleTaskDeferred(validTaskId, new Date('invalid-date'))).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deve atualizar o prazo da tarefa', async () => {
      const newDeadline = new Date('2026-06-01');
      tasks.seed({ id: validTaskId, deadline: new Date('2026-05-01') });

      const result = await service.handleTaskDeferred(validTaskId, newDeadline);
      expect(result.deadline).toEqual(newDeadline);
      expect(tasks.get(validTaskId)?.deadline).toEqual(newDeadline);
    });
  });

  describe('createDeviationAlertForTask', () => {
    it('deve retornar alertCreated: false se nao houver desvio', async () => {
      mockDeviationDetectionService.generateDeviationAlert.mockResolvedValue(null);

      expect(await service.createDeviationAlertForTask(validTaskId)).toEqual({ alertCreated: false });
    });

    it('deve criar alerta e retornar alertCreated: true se houver desvio', async () => {
      mockDeviationDetectionService.generateDeviationAlert.mockResolvedValue({
        message: 'Atraso detectado',
        recommendation: 'Ajustar prazo',
      });
      tasks.seed({ id: validTaskId, project: validProjectId });

      const result = await service.createDeviationAlertForTask(validTaskId);
      expect(result.alertCreated).toBe(true);
      expect(mockAlertsService.upsertForTask).toHaveBeenCalledWith(
        expect.objectContaining({
          taskId: validTaskId,
          projectId: validProjectId,
          type: 'warning',
          message: 'Atraso detectado',
        }),
      );
    });
  });

  describe('moveTaskStatus', () => {
    it('deve rejeitar mover tarefa ja concluida para fora de done', async () => {
      tasks.seed({ id: validTaskId, isConcluded: true, status: 'done' });

      await expect(service.moveTaskStatus(validTaskId, { status: 'doing' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deve direcionar para markAsConcluded ao mover para done', async () => {
      const [task] = tasks.seed({ id: validTaskId, isConcluded: true, status: 'done' });

      expect(await service.moveTaskStatus(validTaskId, { status: 'done' })).toEqual(task);
    });

    it('deve atualizar status no kanban para status diferente de done', async () => {
      tasks.seed({ id: validTaskId, status: 'todo', project: validProjectId });

      const result = await service.moveTaskStatus(validTaskId, { status: 'doing', toOrder: 1 });
      expect(result).toMatchObject({ status: 'doing', kanbanOrder: 1 });
      // antes da Fase 7 mover no mural não avisava ninguém
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'task.status_moved',
        expect.objectContaining({
          previousStatus: 'todo',
          newStatus: 'doing',
          projectId: validProjectId,
        }),
      );
    });

    it('sem ordem pedida, vai para o fim da coluna de destino', async () => {
      tasks.seed(
        { id: validTaskId, status: 'todo', project: validProjectId },
        { status: 'doing', project: validProjectId, kanbanOrder: 7 },
      );

      const result = await service.moveTaskStatus(validTaskId, { status: 'doing' });
      expect(result.kanbanOrder).toBe(8);
    });
  });
});
