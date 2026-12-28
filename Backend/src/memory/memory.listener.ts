import { Injectable } from '@nestjs/common';
import {
  BrainDumpChangedEvent,
  DomainEvents,
  NoteChangedEvent,
  OnDomainEvent,
  TaskCompletedEvent,
  TaskDeletedEvent,
  TaskStatusMovedEvent,
  TaskUpdatedEvent,
  idText,
} from '../shared/events';
import { MemoryService } from './memory.service';

/** Mantém a memória igual às tarefas, à Descarga e às notas não particulares. Repetir não muda nada. */
@Injectable()
export class MemoryListener {
  constructor(private readonly memory: MemoryService) {}

  @OnDomainEvent(DomainEvents.TaskCompleted, { retry: true })
  onCompleted(event: TaskCompletedEvent): Promise<void> {
    return this.memory.refresh(event.userId, 'task', idText(event.task._id));
  }

  @OnDomainEvent(DomainEvents.TaskUpdated, { retry: true })
  onUpdated(event: TaskUpdatedEvent): Promise<void> {
    return this.memory.refresh(event.userId, 'task', idText(event.task._id));
  }

  /** Voltou para o mural: não é mais algo que a pessoa terminou. */
  @OnDomainEvent(DomainEvents.TaskStatusMoved, { retry: true })
  onMoved(event: TaskStatusMovedEvent): Promise<void> {
    return this.memory.refresh(event.userId, 'task', idText(event.task._id));
  }

  /** Vale mesmo com a memória desligada: o que foi apagado não pode continuar guardado. */
  @OnDomainEvent(DomainEvents.TaskDeleted, { retry: true })
  onDeleted(event: TaskDeletedEvent): Promise<void> {
    return this.memory.forget('task', event.taskId);
  }

  @OnDomainEvent(DomainEvents.BrainDumpChanged, { retry: true })
  onDump(event: BrainDumpChangedEvent): Promise<void> {
    return event.deleted
      ? this.memory.forget('dump', event.itemId)
      : this.memory.refresh(event.userId, 'dump', event.itemId);
  }

  /** Nota apagada ou marcada como particular sai mesmo com a memória desligada (ADR-039). */
  @OnDomainEvent(DomainEvents.NoteChanged, { retry: true })
  onNote(event: NoteChangedEvent): Promise<void> {
    return event.removed
      ? this.memory.forget('note', event.noteId)
      : this.memory.refresh(event.userId, 'note', event.noteId);
  }
}
