import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type BulkTasksCreatedEvent,
  type TaskCreatedEvent,
} from '../../shared/events';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { RpgQueueService } from '../services/rpg-queue.service';

@Injectable()
export class RpgTaskListener {
  constructor(
    private readonly queue: RpgQueueService,
    private readonly tasks: TaskRepository,
  ) {}

  @OnDomainEvent(DomainEvents.TaskCreated)
  async onTaskCreated(event: TaskCreatedEvent): Promise<void> {
    const task = event?.task as unknown as Record<string, unknown> | undefined;
    const taskId = idText(task?._id);
    if (!taskId || task?.kind === 'upkeep') return;
    const userId = event.userId || DEFAULT_USER_ID;

    await this.queue.enqueue(userId, {
      taskId,
      name: typeof task?.name === 'string' ? task.name : 'Missão',
      description: typeof task?.description === 'string' ? task.description : undefined,
      difficulty: typeof task?.difficult === 'number' ? task.difficult : 1,
      pomodorosPlanned: typeof task?.pomodorosPlanned === 'number' ? task.pomodorosPlanned : 1,
      milestoneId: typeof task?.milestoneId === 'string' ? task.milestoneId : null,
      rtmRisk: task?.rtmRisk === true,
      kind: typeof task?.kind === 'string' ? task.kind : 'quest',
      projectId: event.projectId ?? idText(task?.project) ?? null,
      waveId: typeof task?.waveId === 'string' ? task.waveId : null,
    });
  }

  /** Lotes da WBS usam geração procedural determinística local para proteger a cota de IA (Q3). */
  @OnDomainEvent(DomainEvents.TasksBulkCreated)
  async onBulkCreated(event: BulkTasksCreatedEvent): Promise<void> {
    if (!event?.taskIds?.length) return;
    const rows = await this.tasks.find({ ids: event.taskIds });
    const userId = event.userId || DEFAULT_USER_ID;
    for (const task of rows) {
      if (task.kind === 'upkeep') continue;
      await this.queue.enqueue(
        userId,
        {
          taskId: task.id,
          name: task.name,
          description: task.description,
          difficulty: task.difficult,
          pomodorosPlanned: task.pomodorosPlanned,
          milestoneId: task.milestoneId,
          rtmRisk: task.rtmRisk,
          kind: task.kind,
          projectId: task.project ?? null,
          waveId: task.waveId ?? null,
        },
        { proceduralOnly: true },
      );
    }
  }
}
