import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  DomainEvents,
  EventEmitterDomainEventBus,
  OnDomainEvent,
  TaskDeletedEvent,
  domainListeners,
  setListenerFailureSink,
  type ListenerFailure,
} from '@src/shared/events';

class FlakyListener {
  calls: string[] = [];
  fail = false;

  @OnDomainEvent(DomainEvents.TaskDeleted)
  async onDeleted(event: TaskDeletedEvent): Promise<void> {
    this.calls.push(event.taskId);
    if (this.fail) throw new Error('caiu');
  }
}

describe('@OnDomainEvent e o barramento (Fase 7, item 1)', () => {
  afterEach(() => setListenerFailureSink(null));

  it('registra o ouvinte com o id Classe.método e o método original', () => {
    const entry = domainListeners().find((e) => e.listenerId === 'FlakyListener.onDeleted');
    expect(entry).toMatchObject({ eventName: 'task.deleted', listenerClass: FlakyListener });
    expect(entry?.handler).not.toBe(FlakyListener.prototype.onDeleted);
  });

  it('um erro do ouvinte não sobe: vai para quem guarda as falhas', async () => {
    const sink = jest.fn<Promise<void>, [ListenerFailure]>().mockResolvedValue();
    setListenerFailureSink(sink);
    const listener = new FlakyListener();
    listener.fail = true;
    const event = new TaskDeletedEvent('t1', 'p1');

    await expect(listener.onDeleted(event)).resolves.toBeUndefined();

    expect(sink).toHaveBeenCalledWith(
      expect.objectContaining({
        eventName: 'task.deleted',
        listenerId: 'FlakyListener.onDeleted',
        event,
      }),
    );
    expect((sink.mock.calls[0][0].error as Error).message).toBe('caiu');
  });

  it('o método original deixa o erro subir (é o que o reprocessamento chama)', async () => {
    const entry = domainListeners().find((e) => e.listenerId === 'FlakyListener.onDeleted')!;
    const listener = new FlakyListener();
    listener.fail = true;
    await expect(entry.handler.call(listener, new TaskDeletedEvent('t2'))).rejects.toThrow('caiu');
  });

  it('sem quem guarde (ou se guardar falhar), só registra no log', async () => {
    const listener = new FlakyListener();
    listener.fail = true;
    await expect(listener.onDeleted(new TaskDeletedEvent('t3'))).resolves.toBeUndefined();

    setListenerFailureSink(() => Promise.reject(new Error('banco fora')));
    await expect(listener.onDeleted(new TaskDeletedEvent('t4'))).resolves.toBeUndefined();
  });

  it('publish avisa sem esperar; publishAndWait espera os ouvintes síncronos', async () => {
    const emitter = new EventEmitter2();
    const bus = new EventEmitterDomainEventBus(emitter);
    const order: string[] = [];
    // o EventEmitter2 aceita ouvinte que devolve promessa, e é ela que o `emitAsync` espera
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    emitter.on('task.deleted', async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push('ouvinte');
    });

    await bus.publishAndWait(DomainEvents.TaskDeleted, new TaskDeletedEvent('t5'));
    order.push('depois');
    expect(order).toEqual(['ouvinte', 'depois']);

    order.length = 0;
    bus.publish(DomainEvents.TaskDeleted, new TaskDeletedEvent('t6'));
    order.push('depois');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(order).toEqual(['depois', 'ouvinte']);
  });

  it('repassa ao relay do Redis quando há um', async () => {
    const relay = { forward: jest.fn() };
    const bus = new EventEmitterDomainEventBus(new EventEmitter2(), relay as never);
    const event = new TaskDeletedEvent('t7');
    bus.publish(DomainEvents.TaskDeleted, event);
    await bus.publishAndWait(DomainEvents.TaskDeleted, event);
    expect(relay.forward).toHaveBeenCalledTimes(2);
    expect(relay.forward).toHaveBeenCalledWith('task.deleted', event);
  });
});
