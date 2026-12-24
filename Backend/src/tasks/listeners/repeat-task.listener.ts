import { Injectable } from '@nestjs/common';
import { DomainEvents, OnDomainEvent, idText, type TaskCompletedEvent } from '../../shared/events';
import { TasksRepeatService } from '../services/workflow/repeat.service';

/** `async: false`, como no hábito: a próxima já existe quando a resposta da conclusão chega ao site. */
@Injectable()
export class RepeatTaskListener {
  constructor(private readonly repeat: TasksRepeatService) {}

  @OnDomainEvent(DomainEvents.TaskCompleted, { async: false })
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const taskId = idText(event.task?._id);
    if (taskId && event.task?.repeat) await this.repeat.createNext(taskId);
  }
}
