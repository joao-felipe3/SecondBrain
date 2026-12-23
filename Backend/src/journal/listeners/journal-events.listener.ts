import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type TaskPostponedEvent,
  type TaskStatusMovedEvent,
} from '../../shared/events';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { TaskHistoryService } from '../services/task-history.service';

const iso = (value: Date | string | undefined): string | null => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

@Injectable()
export class JournalEventsListener {
  constructor(private readonly history: TaskHistoryService) {}

  @OnDomainEvent(DomainEvents.TaskPostponed)
  async onPostponed(event: TaskPostponedEvent): Promise<void> {
    await this.history.add(event.userId || DEFAULT_USER_ID, idText(event.task._id), 'postponed', {
      at: new Date(),
      from: iso(event.previousDeadline),
      to: iso(event.newDeadline),
    });
  }

  @OnDomainEvent(DomainEvents.TaskStatusMoved)
  async onMoved(event: TaskStatusMovedEvent): Promise<void> {
    if (event.previousStatus === event.newStatus) return;
    await this.history.add(event.userId || DEFAULT_USER_ID, idText(event.task._id), 'moved', {
      at: new Date(),
      from: event.previousStatus,
      to: event.newStatus,
    });
  }
}
