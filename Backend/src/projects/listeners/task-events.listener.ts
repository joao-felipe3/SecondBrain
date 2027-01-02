import { Injectable, Logger } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type BulkTasksCreatedEvent,
  type TaskCompletedEvent,
  type TaskCreatedEvent,
  type TaskDeletedEvent,
  type TaskProgressUpdatedEvent,
  type TaskReopenedEvent,
  type TaskStatusMovedEvent,
  type TaskUpdatedEvent,
} from '../../shared/events';
import { ProjectStatsService } from '../services/execution/project-stats.service';
import { EVMProgressService } from '../services/evm/evm-progress.service';

/**
 * Mantém as estatísticas e o EVM do projeto em dia a partir dos eventos das tarefas. Recalcular é idempotente; somar
 * horas não é, então um reprocessamento de `task.completed` ou `task.progress_updated` que já tinha somado as horas
 * somaria de novo (por isso a soma vem depois do recálculo, que é o que mais falha).
 */
@Injectable()
export class TaskEventsListener {
  private readonly logger = new Logger(TaskEventsListener.name);

  constructor(
    private readonly projectStatsService: ProjectStatsService,
    private readonly evmProgressService: EVMProgressService,
  ) {}

  @OnDomainEvent(DomainEvents.TaskCreated)
  async handleTaskCreated(event: TaskCreatedEvent): Promise<void> {
    const projectId = event.projectId || idText(event.task?.project) || undefined;
    if (!projectId) return;
    this.logger.debug(`Recalculating project stats after task creation: ${projectId}`);
    await this.projectStatsService.recalculateProjectStats(projectId);
  }

  @OnDomainEvent(DomainEvents.TaskCompleted)
  async handleTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const projectId = event.projectId || idText(event.task?.project) || undefined;
    if (!projectId) return;

    this.logger.debug(`Recalculating project stats and EVM after task completion: ${projectId}`);
    await this.projectStatsService.recalculateProjectStats(projectId);

    if (event.remainingHours && event.remainingHours > 0) {
      await this.projectStatsService.incrementHoursWorked(projectId, event.remainingHours);
      await this.evmProgressService.recordProgress({
        projectId,
        completedHours: event.remainingHours,
        plannedValue: event.remainingHours,
        source: 'completion',
        taskId: idText(event.task?._id) || undefined,
      });
    }
  }

  /** As horas que a conclusão deu como feitas ficam: a tarefa guarda os pomodoros, e concluir de novo não soma outra vez. */
  @OnDomainEvent(DomainEvents.TaskReopened)
  async handleTaskReopened(event: TaskReopenedEvent): Promise<void> {
    if (event.projectId) await this.projectStatsService.recalculateProjectStats(event.projectId);
  }

  @OnDomainEvent(DomainEvents.TaskDeleted)
  async handleTaskDeleted(event: TaskDeletedEvent): Promise<void> {
    if (!event.projectId) return;
    this.logger.debug(`Recalculating project stats after task deletion: ${event.projectId}`);
    await this.projectStatsService.recalculateProjectStats(event.projectId);
  }

  @OnDomainEvent(DomainEvents.TaskUpdated)
  async handleTaskUpdated(event: TaskUpdatedEvent): Promise<void> {
    if (event.oldProjectId && event.oldProjectId !== event.projectId) {
      this.logger.debug(`Recalculating old project stats after task move: ${event.oldProjectId}`);
      await this.projectStatsService.recalculateProjectStats(event.oldProjectId);
    }
    if (event.projectId) {
      this.logger.debug(`Recalculating project stats after task update: ${event.projectId}`);
      await this.projectStatsService.recalculateProjectStats(event.projectId);
    }
  }

  @OnDomainEvent(DomainEvents.TaskStatusMoved)
  async handleTaskStatusMoved(event: TaskStatusMovedEvent): Promise<void> {
    const projectId = event.projectId || idText(event.task?.project) || undefined;
    if (!projectId) return;
    await this.projectStatsService.recalculateProjectStats(projectId);
  }

  @OnDomainEvent(DomainEvents.TaskProgressUpdated)
  async handleTaskProgressUpdated(event: TaskProgressUpdatedEvent): Promise<void> {
    if (!event.projectId) return;

    await this.projectStatsService.recalculateProjectStats(event.projectId);

    if (event.hoursDelta && event.hoursDelta > 0) {
      await this.projectStatsService.incrementHoursWorked(event.projectId, event.hoursDelta);
      await this.evmProgressService.recordProgress({
        projectId: event.projectId,
        completedHours: event.hoursDelta,
        plannedValue: event.hoursDelta,
        source: event.source || 'pomodoro',
        taskId: event.taskId,
      });
    }
  }

  @OnDomainEvent(DomainEvents.TasksBulkCreated)
  async handleBulkTasksCreated(event: BulkTasksCreatedEvent): Promise<void> {
    if (!event.projectIds || event.projectIds.length === 0) return;

    // um projeto que falha não impede os outros; a falha sobe no fim e fica em `event_failures`
    const failed: string[] = [];
    for (const projectId of event.projectIds) {
      try {
        this.logger.debug(`Recalculating project stats after bulk task creation: ${projectId}`);
        await this.projectStatsService.recalculateProjectStats(projectId);
      } catch (error) {
        this.logger.error(`Failed to recalculate stats on bulk tasks created for ${projectId}`, error);
        failed.push(projectId);
      }
    }
    if (failed.length) {
      throw new Error(`Estatísticas não recalculadas para: ${failed.join(', ')}`);
    }
  }
}
