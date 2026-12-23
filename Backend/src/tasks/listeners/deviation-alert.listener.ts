import { Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type TaskCompletedEvent,
  type TaskProgressUpdatedEvent,
} from '../../shared/events';
import { isMuted } from '../../settings/muted-suggestions';
import { SettingsService } from '../../settings/settings.service';
import { TasksCompletionService } from '../services/workflow/completion.service';

/**
 * Alerta de desvio de tempo (EVM) a partir dos eventos (Fase 7, item 3). Antes `markAsConcluded` criava o alerta no
 * meio da conclusão, e uma falha aqui derrubava a resposta; agora roda depois e uma falha fica em `event_failures`.
 *
 * Ouve também o avanço por pomodoro: o desvio aparece quando acontece, não só no fim. O `AlertsService`
 * guarda um alerta de desvio por tarefa e só atualiza o texto, então pomodoros seguidos não enchem a lista. A rota
 * `POST /tasks/:id/check-deviation` continua e usa o mesmo serviço.
 */
@Injectable()
export class DeviationAlertListener {
  constructor(
    private readonly completion: TasksCompletionService,
    private readonly settings: SettingsService,
  ) {}

  @OnDomainEvent(DomainEvents.TaskCompleted)
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    await this.check(event.userId, idText(event.task?._id));
  }

  @OnDomainEvent(DomainEvents.TaskProgressUpdated)
  async onTaskProgress(event: TaskProgressUpdatedEvent): Promise<void> {
    // `taskId` vazio é só um pedido de recalcular o projeto
    await this.check(event.userId, event.taskId);
  }

  private async check(userId: string, taskId: string): Promise<void> {
    if (!taskId || !Types.ObjectId.isValid(taskId)) return;
    if (isMuted(await this.settings.getSettings(userId), 'time-deviation')) return;
    await this.completion.createDeviationAlertForTask(taskId);
  }
}
