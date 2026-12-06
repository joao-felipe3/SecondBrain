import { model, Types } from 'mongoose';
import {
  BulkTasksCreatedEvent,
  DOMAIN_EVENT_VERSION,
  PomodoroSessionLoggedEvent,
  TaskCompletedEvent,
  TaskCreatedEvent,
  TaskDeletedEvent,
  snapshotOf,
} from '@src/shared/events';
import { TaskSchema } from '@src/tasks/schemas/task.schema';

const TaskModel = model('TaskDomainEventSpec', TaskSchema);

describe('envelope e retrato dos eventos (Fase 7, item 1)', () => {
  it('todo evento traz eventId, occurredAt, userId e version', () => {
    const before = Date.now();
    const event = new TaskDeletedEvent('t1', 'p1');
    expect(event.eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(event.occurredAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(event.version).toBe(DOMAIN_EVENT_VERSION);
    expect(event.userId).toBe('default-user');
    expect(new TaskDeletedEvent('t1').eventId).not.toBe(event.eventId);
  });

  it('o dono vem da tarefa (P-03) ou do userId informado', () => {
    expect(new TaskCreatedEvent({ _id: 'x', userId: 'ana' }).userId).toBe('ana');
    expect(new TaskCreatedEvent({ _id: 'x' }).userId).toBe('default-user');
    const session = { id: 's', taskId: null, kind: 'focus' } as never;
    expect(new PomodoroSessionLoggedEvent('bia', session).userId).toBe('bia');
    expect(new PomodoroSessionLoggedEvent('  ', session).userId).toBe('default-user');
  });

  it('guarda um retrato puro da tarefa, nunca o documento Mongoose', () => {
    const project = new Types.ObjectId();
    const doc = new TaskModel({ name: 'Ler', pomodorosPlanned: 2, priority: 3, project });

    const event = new TaskCompletedEvent(doc, undefined, 1);

    expect(event.task).not.toBeInstanceOf(TaskModel);
    expect(typeof (event.task as { save?: unknown }).save).toBe('undefined');
    expect(event.task).toMatchObject({ name: 'Ler', priority: 3, pomodorosPlanned: 2 });
    expect(String(event.task._id)).toBe(String(doc._id));
    // o projeto vem do retrato quando não é passado
    expect(event.projectId).toBe(String(project));
    // mudar o documento depois não muda o evento
    doc.name = 'Outro';
    expect(event.task.name).toBe('Ler');
  });

  it('a criação em lote leva só os ids das tarefas', () => {
    const a = new TaskModel({ name: 'A', pomodorosPlanned: 1 });
    const event = new BulkTasksCreatedEvent([a, { _id: 'b' }, {}], ['p1']);
    expect(event.taskIds).toEqual([String(a._id), 'b']);
    expect(event).not.toHaveProperty('tasks');
  });

  it('snapshotOf aceita objeto simples, documento e vazio', () => {
    expect(snapshotOf({ a: 1 })).toEqual({ a: 1 });
    expect(snapshotOf(null)).toEqual({});
    expect(snapshotOf(new TaskModel({ name: 'X', pomodorosPlanned: 1 }))).toMatchObject({ name: 'X' });
  });
});
