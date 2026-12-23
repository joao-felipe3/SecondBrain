import { Injectable } from '@nestjs/common';
import { DomainEvents, OnDomainEvent, type TaskDeletedEvent } from '../../shared/events';
import { TaskImpactService } from '../services/dependencies/task-impact.service';

/**
 * Tarefa excluída: as dependências que a citam saem junto. Toda dependência pertence a um projeto, e o evento sai para
 * toda tarefa de projeto; repetir não muda nada.
 */
@Injectable()
export class DependencyCleanupListener {
  constructor(private readonly impact: TaskImpactService) {}

  @OnDomainEvent(DomainEvents.TaskDeleted)
  async onTaskDeleted(event: TaskDeletedEvent): Promise<void> {
    if (event.taskId) await this.impact.removeLinksOf(event.taskId);
  }
}
