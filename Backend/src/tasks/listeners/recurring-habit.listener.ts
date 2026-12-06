import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type TaskCompletedEvent,
  type TaskRecurringSkippedEvent,
} from '../../shared/events';
import { TasksCompletionService } from '../services/workflow/completion.service';

/**
 * Histórico do hábito a partir dos eventos (Fase 7, item 3): concluir marca a ocorrência como `completed` e agenda a
 * próxima; pular agenda a próxima. Antes isso ficava dentro de `markAsConcluded` e de `handleTaskSkipped`.
 *
 * `async: false`: quem conclui ou pula usa `publishAndWait`, então a próxima ocorrência já existe quando a resposta
 * chega ao Frontend (o mural a mostra sem buscar de novo). Uma falha aqui não desfaz a conclusão: fica em
 * `event_failures` para reprocessar.
 */
@Injectable()
export class RecurringHabitListener {
  constructor(private readonly completion: TasksCompletionService) {}

  @OnDomainEvent(DomainEvents.TaskCompleted, { async: false })
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const taskId = idText(event.task?._id);
    if (!taskId || !event.task?.recurringRule) return;
    await this.completion.handleTaskCompletion(taskId);
  }

  @OnDomainEvent(DomainEvents.TaskRecurringSkipped, { async: false })
  async onTaskSkipped(event: TaskRecurringSkippedEvent): Promise<void> {
    const taskId = idText(event.task?._id);
    if (!taskId || !event.task?.recurringRule) return;
    await this.completion.scheduleNextOccurrenceOf(taskId);
  }
}
