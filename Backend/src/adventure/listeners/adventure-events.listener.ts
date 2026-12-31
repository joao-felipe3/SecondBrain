import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  type PomodoroSessionLoggedEvent,
  type StudyRewardedEvent,
} from '../../shared/events';
import { AdventureService } from '../services/adventure.service';

/** A aventura só escuta: nada no fluxo de tarefas depende dela. */
@Injectable()
export class AdventureEventsListener {
  constructor(private readonly adventure: AdventureService) {}

  /** O estudo não tem tarefa: anda a quest ativa, qualquer que seja. */
  @OnDomainEvent(DomainEvents.StudyRewarded)
  async onStudyRewarded({ userId, sessionId }: StudyRewardedEvent): Promise<void> {
    await this.adventure.onFocusFinished(userId, {
      sessionId: `study:${sessionId}`,
      taskId: null,
      anyTask: true,
    });
  }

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
