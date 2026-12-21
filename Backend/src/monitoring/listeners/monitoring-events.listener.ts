import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type PomodoroSessionLoggedEvent,
  type TaskStatusMovedEvent,
} from '../../shared/events';
import { GuardianSignalsService } from '../services/guardian-signals.service';
import { MonitoringSignalsService } from '../services/monitoring-signals.service';

@Injectable()
export class MonitoringEventsListener {
  constructor(
    private readonly signals: MonitoringSignalsService,
    private readonly guardian: GuardianSignalsService,
  ) {}

  @OnDomainEvent(DomainEvents.PomodoroSessionLogged)
  async onPomodoroSessionLogged(event: PomodoroSessionLoggedEvent): Promise<void> {
    const { session, userId } = event;
    if (session.kind === 'short-break' || session.kind === 'long-break') {
      return;
    }

    if (session.kind === 'maker') {
      await this.guardian.markInterruptionsOfSession(
        userId,
        new Date(session.startedAt),
        new Date(session.endedAt),
      );
    }

    await this.signals.recordSignal(userId, {
      source: 'app',
      text: `Sessão ${session.kind} ${session.completed ? 'concluída' : 'interrompida'}`,
      categoryHint: session.completed ? 'focus-complete' : 'focus-incomplete',
      activeTaskId: session.taskId ?? undefined,
    });
  }

  @OnDomainEvent(DomainEvents.TaskStatusMoved)
  async onTaskStatusMoved(event: TaskStatusMovedEvent): Promise<void> {
    if (event.newStatus !== 'doing') return;
    await this.signals.recordSignal(event.userId, {
      source: 'app',
      text: `Missão em andamento: ${event.task.name}`,
      categoryHint: 'task-doing',
      activeTaskId: idText(event.task._id) || undefined,
    });
  }
}
