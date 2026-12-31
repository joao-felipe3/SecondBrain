/** Fila em segundo plano (Fase 16, itens 3 e 6, ADR-033). */
import mongoose, { type Connection, type Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { BackgroundJob, BackgroundJobSchema } from '@src/shared/jobs/background-job.schema';
import { JOB_TUNING, JobPostponed, JobQueue, retryDelay } from '@src/shared/jobs/job-queue.service';

jest.setTimeout(60_000);

const MINUTE = 60_000;

describe('JobQueue', () => {
  let server: MongoMemoryServer;
  let conn: Connection;
  let jobs: Model<BackgroundJob>;
  let queue: JobQueue;
  let now: Date;
  const clock = () => now;
  const later = (ms: number) => (now = new Date(now.getTime() + ms));
  const only = async () => (await jobs.findOne().lean())!;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    conn = await mongoose.createConnection(server.getUri()).asPromise();
    jobs = conn.model<BackgroundJob>(BackgroundJob.name, BackgroundJobSchema);
    await jobs.syncIndexes();
  });

  afterAll(async () => {
    await conn.close();
    await server.stop();
  });

  beforeEach(async () => {
    await jobs.deleteMany({});
    queue = new JobQueue(jobs);
    now = new Date('2026-12-24T12:00:00.000Z');
  });

  it('faz uma vez só, mesmo pedido de novo antes, ao mesmo tempo ou depois', async () => {
    const seen: unknown[] = [];
    queue.register('somar', async (payload, key) => {
      seen.push([key, payload]);
    });
    await Promise.all([1, 2, 3].map(() => queue.add('somar', 'a', { n: 1 }, now)));
    expect(await queue.runDue(clock)).toBe(1);
    await queue.add('somar', 'a', { n: 2 }, now);
    expect(await queue.runDue(clock)).toBe(0);
    expect(seen).toEqual([['a', { n: 1 }]]);
    const job = await only();
    expect(job).toMatchObject({ status: 'done', attempts: 1 });
    expect(job.expireAt!.getTime() - now.getTime()).toBe(JOB_TUNING.keepDoneDays * 86_400_000);
  });

  it('um trabalho adiado volta na hora marcada, quantas vezes for preciso, sem contar como falha', async () => {
    let held = 6;
    const run = jest.fn(async () => {
      if (held-- > 0) throw new JobPostponed(new Date(now.getTime() + 15 * MINUTE));
    });
    queue.register('aviso', run);
    await queue.add('aviso', 'a', {}, now);
    for (let i = 0; i < 6; i++) {
      await queue.runDue(clock);
      expect(await only()).toMatchObject({ status: 'queued', attempts: 0 });
      later(14 * MINUTE);
      expect(await queue.runDue(clock)).toBe(0);
      later(MINUTE);
    }
    await queue.runDue(clock);
    expect(await only()).toMatchObject({ status: 'done', attempts: 1 });
    expect(run).toHaveBeenCalledTimes(7);
  });

  it('o servidor de desenvolvimento, no mesmo banco, não pega o trabalho do servidor de uso', async () => {
    const { NODE_ENV } = process.env;
    const doneBy = async (name: string) => {
      process.env.NODE_ENV = name;
      const run = jest.fn().mockResolvedValue(undefined);
      const other = new JobQueue(jobs);
      other.register('lembrete', run);
      other.onApplicationBootstrap();
      other.wake();
      await other.onModuleDestroy();
      return run.mock.calls.length;
    };
    await queue.add('lembrete', 'a');
    try {
      expect(await doneBy('development')).toBe(0);
      expect((await only()).status).toBe('queued');
      expect(await doneBy('production')).toBe(1);
    } finally {
      process.env.NODE_ENV = NODE_ENV;
    }
  });

  it('espera a hora marcada, e um tipo sem dono fica guardado', async () => {
    queue.register('somar', async () => undefined);
    await queue.add('somar', 'depois', {}, new Date(now.getTime() + MINUTE));
    await queue.add('desconhecido', 'x', {}, now);
    expect(await queue.runDue(clock)).toBe(0);
    later(MINUTE);
    expect(await queue.runDue(clock)).toBe(1);
    expect(await jobs.countDocuments({ status: 'queued', kind: 'desconhecido' })).toBe(1);
  });

  it('a falha espera cada vez mais, desiste no limite, e pedir de novo recomeça', async () => {
    let failing = true;
    queue.register('instavel', async () => {
      if (failing) throw new Error('fora do ar');
    });
    await queue.add('instavel', 'a', {}, now);
    for (let attempt = 1; attempt < JOB_TUNING.maxAttempts; attempt += 1) {
      expect(await queue.runDue(clock)).toBe(1);
      const job = await only();
      expect(job).toMatchObject({ status: 'queued', attempts: attempt, lastError: 'fora do ar' });
      expect(job.runAt.getTime() - now.getTime()).toBe(retryDelay(attempt));
      expect(await queue.runDue(clock)).toBe(0);
      later(retryDelay(attempt));
    }
    await queue.runDue(clock);
    expect(await only()).toMatchObject({ status: 'dead', attempts: JOB_TUNING.maxAttempts });
    later(86_400_000);
    expect(await queue.runDue(clock)).toBe(0);

    failing = false;
    await queue.add('instavel', 'a', {}, now);
    expect(await queue.runDue(clock)).toBe(1);
    expect(await only()).toMatchObject({ status: 'done', attempts: 1, lastError: null });
  });

  it('um processo que caiu no meio não perde o trabalho, e o atrasado não encerra a tentativa nova', async () => {
    let release = () => {};
    const stuck = new Promise<void>((resolve) => (release = resolve));
    queue.register('longo', () => stuck);
    await queue.add('longo', 'a', {}, now);
    const first = queue.runDue(clock);
    while ((await only()).status !== 'running') await new Promise((r) => setTimeout(r, 5));

    const other = new JobQueue(jobs);
    other.register('longo', async () => {
      throw new Error('de novo não');
    });
    expect(await other.runDue(clock)).toBe(0); // ainda é do primeiro
    later(JOB_TUNING.leaseMs);
    expect(await other.runDue(clock)).toBe(1);
    release();
    await first;
    // o primeiro terminou tarde demais: vale o que a segunda tentativa gravou
    expect(await only()).toMatchObject({ status: 'queued', attempts: 2, lastError: 'de novo não' });
  });

  it('o trabalho que sempre derruba o processo não fica voltando para sempre', async () => {
    const handler = jest.fn();
    queue.register('fatal', handler);
    await jobs.create({
      kind: 'fatal',
      key: 'a',
      status: 'running',
      attempts: JOB_TUNING.maxAttempts,
      runAt: now,
      lockedUntil: now,
    });
    await queue.runDue(clock);
    expect(handler).not.toHaveBeenCalled();
    expect(await only()).toMatchObject({ status: 'dead' });
  });
});
