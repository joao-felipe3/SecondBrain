import { Injectable } from '@nestjs/common';
import { DomainEvents, OnDomainEvent, type PomodoroSessionLoggedEvent } from '../../shared/events';
import { AdventureService } from '../services/adventure.service';

/** A aventura só escuta: nada no fluxo de tarefas depende dela. */
@Injectable()
export class AdventureEventsListener {
  constructor(private readonly adventure: AdventureService) {}

  @OnDomainEvent(DomainEvents.PomodoroSessionLogged)
  async onPomodoroSessionLogged(event: PomodoroSessionLoggedEvent): Promise<void> {
    const { session, userId } = event;
    // o sprint de poucos minutos não anda a história
    if (session.kind !== 'focus' && session.kind !== 'maker') return;
    if (!session.completed) return this.adventure.onFocusInterrupted(userId, session.taskId);
    await this.adventure.onFocusFinished(userId, {
      sessionId: session.id,
      taskId: session.taskId,
    });
  }
}
