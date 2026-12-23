import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { MoveTaskStatusDto } from '../../dto/task/move-task-status.dto';
import { Types } from 'mongoose';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { TaskAlertDocument } from '../../schemas/task-alert.schema';
import {
  DomainEventBus,
  DomainEvents,
  TaskCompletedEvent,
  TaskPostponedEvent,
  TaskProgressUpdatedEvent,
  TaskRecurringSkippedEvent,
  TaskStatusMovedEvent,
} from '../../../shared/events';
import { TasksMetricsService } from '../analysis/metrics.service';
import { DeviationDetectionService, AlertsService, type DeviationResult } from '../monitoring';
import { TasksRecurringService } from './recurring.service';
import { TasksWriteService } from './write.service';
import { resolveTargetOrder } from './utils/kanban.utils';

function localCalendarDay(date: Date): string {
  if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0) {
    return date.toISOString().slice(0, 10);
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Injectable()
export class TasksCompletionService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly events: DomainEventBus,
    private readonly metricsService: TasksMetricsService,
    private readonly deviationDetectionService: DeviationDetectionService,
    private readonly alertsService: AlertsService,
    private readonly tasksRecurringService: TasksRecurringService,
    private readonly tasksWriteService: TasksWriteService,
  ) {}

  // ===========================================================================
  // 1. Public API: Lifecycle / Completion
  // ===========================================================================

  async markAsConcluded(id: string): Promise<TaskRecord> {
    this.validateTaskId(id);

    const task = await this.getTaskOrThrow(id);
    if (task.isConcluded) {
      return task;
    }

    const { remainingHours } = this.calculateRemainingPomodorosAndHours(task);

    const concluded = { ...task, ...(await this.concludedFields(task)) };
    this.metricsService.applyEvmMetrics(concluded, concluded);
    const updatedTask = await this.saveChanges(id, task, concluded);

    // Espera só os ouvintes síncronos: o do hábito (`RecurringHabitListener`) agenda a próxima ocorrência antes da
    // resposta, como o Frontend espera. XP, estatísticas do projeto e alerta de desvio rodam depois.
    const projectId = updatedTask.project ? String(updatedTask.project) : undefined;
    await this.events.publishAndWait(
      DomainEvents.TaskCompleted,
      new TaskCompletedEvent(updatedTask, projectId, remainingHours),
    );

    return updatedTask;
  }

  // ===========================================================================
  // 2. Public API: Pomodoro Management
  // ===========================================================================

  async incrementPomodorosDid(id: string): Promise<TaskRecord> {
    this.validateTaskId(id);

    const task = await this.getTaskOrThrow(id);
    const progressed = { ...task, pomodorosDid: (task.pomodorosDid || 0) + 1 };

    this.metricsService.applyEvmMetrics(progressed, progressed);
    const updatedTask = await this.saveChanges(id, task, progressed);

    const projectId = updatedTask.project ? String(updatedTask.project) : undefined;
    this.events.publish(
      DomainEvents.TaskProgressUpdated,
      new TaskProgressUpdatedEvent(id, projectId, updatedTask.pomodorosDid, 0.5, 'pomodoro'),
    );

    return updatedTask;
  }

  /** Devolve pomodoros contados por engano. Tarefa concluída fica como está. */
  async removePomodorosDid(id: string, count: number): Promise<void> {
    this.validateTaskId(id);
    const task = await this.tasks.findById(id);
    if (!task || task.isConcluded || count <= 0) return;
    const reduced = { ...task, pomodorosDid: Math.max(0, (task.pomodorosDid || 0) - count) };
    this.metricsService.applyEvmMetrics(reduced, reduced);
    const saved = await this.saveChanges(id, task, reduced);
    const projectId = saved.project ? String(saved.project) : undefined;
    this.events.publish(
      DomainEvents.TaskProgressUpdated,
      new TaskProgressUpdatedEvent(id, projectId, saved.pomodorosDid, 0, 'pomodoro'),
    );
  }

  // ===========================================================================
  // 3. Public API: Recurring / Deferred Workflows
  // ===========================================================================

  /** Ocorrência de hábito concluída: marca `completed` e agenda a próxima. Chamado pelo `RecurringHabitListener`. */
  async handleTaskCompletion(taskId: string): Promise<TaskRecord | null> {
    const task = await this.tasks.findById(taskId);
    if (!task) {
      return null;
    }

    if (task.recurringRule) {
      await this.tasks.update(taskId, { recurringState: 'completed' });

      await this.scheduleNextRecurringOccurrence(task);
    }

    return task;
  }

  /** Agenda a ocorrência seguinte de um hábito (depois de pular). Chamado pelo `RecurringHabitListener`. */
  async scheduleNextOccurrenceOf(taskId: string): Promise<void> {
    const task = await this.tasks.findById(taskId);
    if (task) await this.scheduleNextRecurringOccurrence(task);
  }

  async handleTaskSkipped(taskId: string): Promise<TaskRecord> {
    await this.getTaskOrThrow(taskId);

    const updatedTask = await this.tasks.update(taskId, {
      recurringState: 'skipped',
      isConcluded: true,
      status: 'done',
      statusUpdatedAt: new Date(),
    });

    if (!updatedTask) {
      throw new NotFoundException(`Task with id ${taskId} not found`);
    }

    // O `RecurringHabitListener` agenda a próxima ocorrência antes da resposta; o jogo registra o pulo depois.
    const projectId = updatedTask.project ? String(updatedTask.project) : undefined;
    await this.events.publishAndWait(
      DomainEvents.TaskRecurringSkipped,
      new TaskRecurringSkippedEvent(updatedTask, projectId),
    );

    return updatedTask;
  }

  async handleTaskDeferred(taskId: string, newDeadline: Date): Promise<TaskRecord> {
    this.validateTaskId(taskId);

    const parsedDeadline = new Date(newDeadline);
    if (Number.isNaN(parsedDeadline.getTime())) {
      throw new BadRequestException('newDeadline inválido');
    }

    // Check if task exists first
    const existing = await this.getTaskOrThrow(taskId);
    const oldDate = new Date(existing.deadline);
    const oldDay = Number.isNaN(oldDate.getTime()) ? '' : localCalendarDay(oldDate);
    const nextDay = localCalendarDay(parsedDeadline);
    const movedForward = !existing.isConcluded && Boolean(oldDay) && nextDay > oldDay;

    let updatedTask = await this.tasks.update(taskId, {
      deadline: parsedDeadline,
      statusUpdatedAt: new Date(),
    });

    if (!updatedTask) {
      throw new NotFoundException(`Task with id ${taskId} not found`);
    }

    if (movedForward) {
      const incremented = await this.tasks.incrementPostponeCount(taskId);
      if (incremented) updatedTask = incremented;
      this.events.publish(
        DomainEvents.TaskPostponed,
        new TaskPostponedEvent(
          updatedTask,
          updatedTask.postponeCount ?? 1,
          existing.deadline,
          parsedDeadline,
        ),
      );
    }

    return updatedTask;
  }

  // ===========================================================================
  // 4. Public API: Monitoring & Alerts
  // ===========================================================================

  /** Só a leitura do desvio, para a ficha da tarefa; não cria alerta. */
  async getDeviation(taskId: string): Promise<DeviationResult> {
    this.validateTaskId(taskId);
    return this.deviationDetectionService.checkTimeDeviation(taskId);
  }

  async createDeviationAlertForTask(taskId: string): Promise<{
    alertCreated: boolean;
    alert?: TaskAlertDocument;
  }> {
    const deviation = await this.deviationDetectionService.generateDeviationAlert(taskId);
    if (!deviation) {
      return { alertCreated: false };
    }

    const task = await this.tasks.findById(taskId);
    if (!task) {
      return { alertCreated: false };
    }

    const created = await this.alertsService.upsertForTask({
      taskId: task.id,
      kind: 'deviation',
      projectId: task.project,
      type: 'warning',
      message: deviation.message || 'O tempo gasto passou do esperado',
      recommendation: deviation.recommendation,
    });

    return { alertCreated: true, alert: created };
  }

  // ===========================================================================
  // 5. Public API: Kanban Status Movement
  // ===========================================================================

  public async moveTaskStatus(id: string, move: MoveTaskStatusDto): Promise<TaskRecord> {
    this.validateTaskId(id);

    const task = await this.getTaskOrThrow(id);
    const toStatus = move.status;

    if (task.isConcluded && toStatus !== 'done') {
      throw new BadRequestException('Tarefa concluída não pode ser movida para fora de "done"');
    }

    if (toStatus === 'done') {
      return this.markAsConcluded(id);
    }

    const projectId = task.project;
    const targetOrder = await resolveTargetOrder(this.tasks, projectId, toStatus, move);

    const updatedTask = await this.tasks.update(String(id), {
      status: toStatus,
      statusUpdatedAt: new Date(),
      kanbanOrder: targetOrder,
    });

    if (!updatedTask) {
      throw new NotFoundException(`Task with id ${id} not found`);
    }

    // Antes nenhum evento saía ao mover no mural (inventário da linha de base da Fase 7).
    this.events.publish(
      DomainEvents.TaskStatusMoved,
      new TaskStatusMovedEvent(updatedTask, task.status || 'todo', String(toStatus), projectId),
    );

    return updatedTask;
  }

  // ===========================================================================
  // 6. Private Helpers: Validations & Streaks
  // ===========================================================================

  private validateTaskId(id: string): void {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
  }

  private async getTaskOrThrow(id: string): Promise<TaskRecord> {
    const task = await this.tasks.findById(id);
    if (!task) {
      throw new NotFoundException(`Task with id ${id} not found`);
    }
    return task;
  }

  /** Grava os campos que mudaram entre `before` e `after` (o EVM recalculado entra junto). */
  private async saveChanges(id: string, before: TaskRecord, after: TaskRecord): Promise<TaskRecord> {
    const patch = Object.fromEntries(
      Object.entries(after).filter(
        ([key, value]) =>
          key !== 'id' &&
          key !== '_id' &&
          JSON.stringify(value) !== JSON.stringify((before as unknown as Record<string, unknown>)[key]),
      ),
    );
    const saved = await this.tasks.update(id, patch);
    if (!saved) {
      throw new NotFoundException(`Task with id ${id} not found`);
    }
    return saved;
  }

  private calculateRemainingPomodorosAndHours(task: TaskRecord): {
    remainingPomodoros: number;
    remainingHours: number;
  } {
    const currentPomodorosDid = Math.max(0, task.pomodorosDid || 0);
    const plannedPomodoros = Math.max(0, task.pomodorosPlanned || 0);
    const remainingPomodoros = Math.max(0, plannedPomodoros - currentPomodorosDid);
    const remainingHours = remainingPomodoros * 0.5;

    return { remainingPomodoros, remainingHours };
  }

  private async concludedFields(task: TaskRecord): Promise<Partial<TaskRecord>> {
    const currentPomodorosDid = Math.max(0, task.pomodorosDid || 0);
    const plannedPomodoros = Math.max(0, task.pomodorosPlanned || 0);
    const remainingPomodoros = Math.max(0, plannedPomodoros - currentPomodorosDid);

    // Com ou sem projeto, concluída vai para "done" (antes a tarefa solta ficava concluída em "todo"). Sem projeto, a
    // ordem conta entre as tarefas soltas (`projectId: null` também pega o campo ausente).
    const lastDone = await this.tasks.findOne(
      { projectId: task.project ?? null, status: 'done' },
      { sort: [['kanbanOrder', -1]] },
    );
    return {
      isConcluded: true,
      ...(remainingPomodoros > 0 ? { pomodorosDid: plannedPomodoros } : {}),
      status: 'done',
      kanbanOrder: (lastDone?.kanbanOrder || 0) + 1,
      statusUpdatedAt: new Date(),
    };
  }

  // ===========================================================================
  // 7. Private Helpers: Scheduling
  // ===========================================================================

  private async scheduleNextRecurringOccurrence(task: TaskRecord): Promise<void> {
    if (!task.recurringRule) return;

    const recurringRule = this.tasksRecurringService.normalizeRecurringRule(task.recurringRule);
    if (!recurringRule) return;

    const baseDate = task.deadline || task.createdAt || new Date();
    const nextDeadline = this.tasksRecurringService.calculateNextRecurringDate(baseDate, recurringRule);
    if (!nextDeadline) return;

    const payload = this.tasksRecurringService.buildOccurrencePayload(task, nextDeadline);
    await this.tasksWriteService.createTaskCore(payload);
  }
}
