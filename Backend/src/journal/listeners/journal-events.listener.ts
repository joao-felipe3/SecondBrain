import { Injectable } from '@nestjs/common';
import { CharacterService } from '../../gamification/services/character.service';
import { EnergyReaderService } from '../../gamification/services/energy-reader.service';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type TaskCompletedEvent,
  type TaskPostponedEvent,
  type TaskSnapshot,
  type TaskStatusMovedEvent,
} from '../../shared/events';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { momentFacts, type MomentFacts } from '../rules/moment-facts.util';
import { TaskHistoryService } from '../services/task-history.service';

const iso = (value: Date | string | undefined): string | null => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

@Injectable()
export class JournalEventsListener {
  constructor(
    private readonly history: TaskHistoryService,
    private readonly character: CharacterService,
    private readonly energy: EnergyReaderService,
  ) {}

  @OnDomainEvent(DomainEvents.TaskPostponed)
  async onPostponed(event: TaskPostponedEvent): Promise<void> {
    const userId = event.userId || DEFAULT_USER_ID;
    const at = new Date();
    await this.history.add(userId, idText(event.task._id), 'postponed', {
      at,
      from: iso(event.previousDeadline),
      to: iso(event.newDeadline),
      facts: await this.factsOf(userId, event.task, at),
    });
  }

  @OnDomainEvent(DomainEvents.TaskCompleted)
  async onCompleted(event: TaskCompletedEvent): Promise<void> {
    const userId = event.userId || DEFAULT_USER_ID;
    // `new Date`: no reprocessamento o evento volta do Mongo, e a data pode vir como texto
    const at = new Date(event.completedAt ?? Date.now());
    const facts = await this.factsOf(userId, event.task, at);
    await this.history.add(userId, idText(event.task._id), 'completed', { at, facts });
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

  private async factsOf(userId: string, task: TaskSnapshot, at: Date): Promise<MomentFacts> {
    const [tz, energy] = await Promise.all([this.character.tzOf(userId), this.energy.read(userId, at)]);
    return momentFacts(task, at, tz, energy.fallback ? null : energy.level);
  }
}
