import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type TaskCompletedEvent,
  type TaskPostponedEvent,
} from '../../shared/events';
import { StartHelpService } from '../services/start-help.service';

/**
 * Registra sinais comportamentais pós-ajuda (concluir no dia ou adiar de novo) para a função de recompensa
 * configurável do aprendizado (Fase 16, item 16, ADR-048). Os sinais só entram no cálculo se a flag estiver ligada.
 */
@Injectable()
export class StartHelpOutcomeListener {
  constructor(private readonly startHelp: StartHelpService) {}

  @OnDomainEvent(DomainEvents.TaskCompleted, { retry: true })
  onCompleted(event: TaskCompletedEvent): Promise<void> {
    return this.startHelp.recordTaskCompleted(event.userId, idText(event.task._id), event.occurredAt);
  }

  @OnDomainEvent(DomainEvents.TaskPostponed, { retry: true })
  onPostponed(event: TaskPostponedEvent): Promise<void> {
    return this.startHelp.recordTaskPostponed(event.userId, idText(event.task._id), event.occurredAt);
  }
}
