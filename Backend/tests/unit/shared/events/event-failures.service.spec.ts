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
import { BackgroundJob, BackgroundJobSchema } from '@src/shared/jobs/background-job.schema';
import { JobQueue } from '@src/shared/jobs/job-queue.service';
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

  @OnDomainEvent(DomainEvents.TaskDeleted, { retry: true })
  async onDeletedWithRetry(event: TaskDeletedEvent): Promise<void> {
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
  let jobModel: Model<BackgroundJob>;
  let queue: JobQueue;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    conn = await mongoose.createConnection(server.getUri()).asPromise();
    failureModel = conn.model<EventFailure>(EventFailure.name, EventFailureSchema);
    await failureModel.syncIndexes();
    jobModel = conn.model<BackgroundJob>(BackgroundJob.name, BackgroundJobSchema);
    await jobModel.syncIndexes();
  });

  afterAll(async () => {
    setListenerFailureSink(null);
    await conn.close();
    await server.stop();
  });

  beforeEach(async () => {
    await failureModel.deleteMany({});
    await jobModel.deleteMany({});
    listener = new ReplayProbeListener();
    const moduleRef = { get: jest.fn(() => listener) };
    queue = new JobQueue(jobModel);
    service = new EventFailuresService(failureModel, moduleRef as never, queue);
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

  it('só o ouvinte que pode repetir é tentado de novo sozinho, e desiste junto com a fila', async () => {
    let now = new Date();
    const next = async () => {
      now = new Date(now.getTime() + 7 * 3_600_000);
      return queue.runDue(() => now);
    };
    await listener.onDeleted(new TaskDeletedEvent('manual'));
    expect(await jobModel.countDocuments()).toBe(0);

    await listener.onDeletedWithRetry(new TaskDeletedEvent('volta'));
    expect(await queue.runDue(() => now)).toBe(0); // espera um pouco antes de tentar
    await next();
    expect(await jobModel.findOne().lean()).toMatchObject({ status: 'queued', attempts: 1 });
    listener.failing = false;
    await next();
    expect(listener.seen).toEqual(['volta']);
    expect(await jobModel.findOne().lean()).toMatchObject({ status: 'done' });

    listener.failing = true;
    const lost = new TaskDeletedEvent('perdido');
    await listener.onDeletedWithRetry(lost);
    while ((await next()) > 0);
    expect(await failureModel.findOne({ eventId: lost.eventId }).lean()).toMatchObject({
      status: 'gave_up',
      attempts: 5,
    });
    expect(await jobModel.countDocuments({ status: 'dead' })).toBe(1);
  });

  it('a falha já resolvida à mão não roda outra vez pela fila', async () => {
    await listener.onDeletedWithRetry(new TaskDeletedEvent('t9'));
    listener.failing = false;
    await service.replayPending();
    await queue.runDue(() => new Date(Date.now() + 3_600_000));
    expect(listener.seen).toEqual(['t9']);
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
