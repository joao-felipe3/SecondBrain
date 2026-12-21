import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type AdventureRegionFinishedEvent,
  type GameLevelUpEvent,
  type TaskCompletedEvent,
} from '../../shared/events';
import { ChroniclesService } from '../chronicles.service';

@Injectable()
export class ChroniclesEventsListener {
  constructor(private readonly chronicles: ChroniclesService) {}

  @OnDomainEvent(DomainEvents.AdventureRegionFinished)
  async onAdventureRegionFinished(event: AdventureRegionFinishedEvent): Promise<void> {
    await this.chronicles.recordRegionEnding(event.userId, event.ending);
  }

  @OnDomainEvent(DomainEvents.GameLevelUp)
  async onLevelUp(event: GameLevelUpEvent): Promise<void> {
    await this.chronicles.recordMilestone(event.userId, event.fromLevel, event.toLevel);
  }

  @OnDomainEvent(DomainEvents.TaskCompleted)
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    if (event.task.kind === 'upkeep') return;
    const taskId = idText(event.task._id);
    if (!taskId) return;
    const taskName =
      typeof event.task.name === 'string' && event.task.name.trim()
        ? event.task.name.trim()
        : 'Missão concluída';
    await this.chronicles.recordVictory(event.userId, {
      taskId,
      taskName,
      projectId: event.projectId,
    });
  }
}
