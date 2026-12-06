import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Model } from 'mongoose';
import {
  DomainEvents,
  EventFailuresService,
  OnDomainEvent,
  TaskDeletedEvent,
  setListenerFailureSink,
} from '@src/shared/events';
import { EventFailure, EventFailureSchema } from '@src/shared/events/event-failure.schema';
import { RedisEventRelay } from '@src/shared/events/redis-event-relay';

/** Ouvinte de teste: falha enquanto `failing` for verdade. */
class ReplayProbeListener {
  failing = true;
  seen: string[] = [];

  @OnDomainEvent(DomainEvents.TaskDeleted)
  async onDeleted(event: TaskDeletedEvent): Promise<void> {
    if (this.failing) throw new Error('fora do ar');
    this.seen.push(event.taskId);
  }
}

describe('EventFailuresService: falhas de ouvinte e reprocessamento (P-04)', () => {
  let server: MongoMemoryServer;
  let conn: Connection;
  let failureModel: Model<EventFailure>;
  let listener: ReplayProbeListener;
  let service: EventFailuresService;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    conn = await mongoose.createConnection(server.getUri()).asPromise();
    failureModel = conn.model<EventFailure>(EventFailure.name, EventFailureSchema);
    await failureModel.syncIndexes();
  });

  afterAll(async () => {
    setListenerFailureSink(null);
    await conn.close();
    await server.stop();
  });

  beforeEach(async () => {
    await failureModel.deleteMany({});
    listener = new ReplayProbeListener();
    const moduleRef = { get: jest.fn(() => listener) };
    service = new EventFailuresService(failureModel, moduleRef as never);
    service.onModuleInit();
  });

  it('guarda a falha com o evento, o ouvinte e o erro', async () => {
    const event = new TaskDeletedEvent('t1', 'p1');
    await listener.onDeleted(event);

    const [saved] = await failureModel.find().lean();
    expect(saved).toMatchObject({
      eventName: 'task.deleted',
      listener: 'ReplayProbeListener.onDeleted',
      eventId: event.eventId,
      userId: 'default-user',
      status: 'pending',
      attempts: 1,
      lastError: { message: 'fora do ar' },
    });
    expect(saved?.payload).toMatchObject({ taskId: 't1', projectId: 'p1' });
  });

  it('a mesma falha de novo soma tentativas em vez de duplicar', async () => {
    const event = new TaskDeletedEvent('t2');
    await listener.onDeleted(event);
    await listener.onDeleted(event);

    const all = await failureModel.find().lean();
    expect(all).toHaveLength(1);
    expect(all[0]?.attempts).toBe(2);
  });

  it('reprocessar chama só aquele ouvinte e marca resolvido', async () => {
    await listener.onDeleted(new TaskDeletedEvent('t3'));
    listener.failing = false;

    const summary = await service.replayPending();

    expect(summary).toMatchObject({ tried: 1, resolved: 1, failed: 0 });
    expect(listener.seen).toEqual(['t3']);
    const [saved] = await failureModel.find().lean();
    expect(saved?.status).toBe('resolved');
    expect(saved?.resolvedAt).toBeInstanceOf(Date);
    // resolvida não volta a ser tentada
    expect(await service.replayPending()).toMatchObject({ tried: 0 });
  });

  it('falhar de novo soma tentativa; no limite, desiste', async () => {
    await listener.onDeleted(new TaskDeletedEvent('t4'));

    expect(await service.replayPending({ maxAttempts: 3 })).toMatchObject({ failed: 1, gaveUp: 0 });
    expect(await service.replayPending({ maxAttempts: 3 })).toMatchObject({ failed: 0, gaveUp: 1 });

    const [saved] = await failureModel.find().lean();
    expect(saved).toMatchObject({ status: 'gave_up', attempts: 3 });
  });

  it('falha de um ouvinte que não existe mais fica como está', async () => {
    await failureModel.create({
      eventName: 'task.deleted',
      listener: 'OuvinteRemovido.handle',
      eventId: 'e-1',
      payload: { taskId: 'x' },
      lastError: { message: 'antigo' },
      attempts: 1,
      status: 'pending',
    });

    expect(await service.replayPending()).toMatchObject({ tried: 0, unknownListener: 1 });
    expect((await failureModel.findOne({ eventId: 'e-1' }).lean())?.status).toBe('pending');
  });
});

describe('RedisEventRelay', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('fica desligado sem a chave, e nos testes mesmo com ela', () => {
    delete process.env.EVENTS_REDIS_PUBSUB;
    expect(new RedisEventRelay().enabled).toBe(false);

    process.env.EVENTS_REDIS_PUBSUB = '1';
    process.env.REDIS_URL = 'redis://localhost:6399';
    const relay = new RedisEventRelay();
    expect(relay.enabled).toBe(false);
    expect(() => relay.forward('task.deleted', {})).not.toThrow();
  });
});
