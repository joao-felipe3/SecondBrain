/** Extensão da Fase 6 pelas rotas: trava, passes e o que o Guardião recebe na sincronização. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { SourceLockService } from '@src/gamification/services/source-lock.service';
import type { GuardianSyncView } from '@src/monitoring/services/guardian-config.service';
import type { SourceLockView } from '@src/monitoring/services/source-unlock.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const MIN = 60_000;

describe('Recompensas que abrem as fontes', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('source-lock');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue({ generateContent: jest.fn().mockResolvedValue('{}') })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const lock = `/monitoring/${USER}/guardian/lock`;
  const view = async () => (await http.get(lock).expect(200)).body as SourceLockView;
  const sync = async (query = '') =>
    (await http.get(`/monitoring/${USER}/guardian/sync${query}`).expect(200)).body as GuardianSyncView;
  let rewardId: string;

  beforeEach(async () => {
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http.patch(`/settings/${USER}`).send({ monitoringEnabled: true }).expect(200);
    // a janela não pode depender da hora em que o teste roda
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const service: { windowsOf: () => Promise<unknown> } = app.get<never>(SourceLockService);
    jest
      .spyOn(service, 'windowsOf')
      .mockResolvedValue([{ day, startsAt: now - 60 * MIN, endsAt: now + 300 * MIN }]);
    const created = await http
      .post(`/rewards/${USER}`)
      .send({
        name: 'Mangá',
        price: 1,
        minutes: 30,
        sources: [{ matchType: 'domain', pattern: 'manga.com' }],
      })
      .expect(201);
    rewardId = (created.body as { id: string }).id;
    await http.patch(lock).send({ enabled: true, confirmed: true }).expect(200);
  });
  afterEach(() => jest.restoreAllMocks());

  it('entrega ao Guardião as janelas, as fontes e os passes', async () => {
    const data = await sync('?extension=on');
    expect(data.lock).toMatchObject({
      sources: [{ matchType: 'domain', pattern: 'manga.com', rewardId }],
      passes: [],
      freeAvailable: true,
    });
    expect(data.lock?.windows).toHaveLength(1);
    expect(data.lock?.task).toBeNull();
    await conn
      .collection('tasks')
      .insertOne({ name: 'Capítulo 3', status: 'doing', statusUpdatedAt: new Date() });
    expect((await sync('?extension=on')).lock?.task).toBe('Capítulo 3');
    expect((await view()).guardian).toEqual({
      connected: true,
      extension: true,
      paused: false,
    });
  });

  it('no modo privado, nada do que a pessoa escreveu em missões e regras chega ao Guardião', async () => {
    const secret = 'Consulta com a psicóloga';
    await conn
      .collection('tasks')
      .insertOne({ name: secret, status: 'doing', statusUpdatedAt: new Date() });
    await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name: secret,
        trigger: { type: 'dopamine-source', category: 'social' },
        action: { type: 'soft-block', message: secret },
      })
      .expect(201);
    await http
      .post(`/monitoring/${USER}/guardian/focus`)
      .send({
        phase: 'focus',
        endsAt: new Date(Date.now() + 25 * MIN).toISOString(),
        taskName: secret,
      })
      .expect(201);
    const open = await sync();
    expect(open).toMatchObject({
      focus: { taskName: secret },
      lock: { task: secret },
      rules: [{ name: secret, action: { message: secret } }],
    });

    await http.patch(`/settings/${USER}`).send({ privateMode: true }).expect(200);
    const hidden = await sync();
    expect(JSON.stringify(hidden)).not.toContain(secret);
    expect(hidden).toMatchObject({
      focus: { phase: 'focus', endsAt: open.focus?.endsAt, taskName: null },
      lock: { task: null, sources: open.lock?.sources },
      rules: [
        {
          id: open.rules[0].id,
          trigger: { type: 'dopamine-source', category: 'social' },
          action: { type: 'soft-block', message: 'O que eu vim fazer aqui?' },
        },
      ],
    });
  });

  it('o passe grátis corre, o foco o interrompe e ele continua depois', async () => {
    const started = await http.post(`${lock}/free-pass`).send({ rewardId }).expect(201);
    expect((started.body as SourceLockView).passes[0].runningUntil).toBeGreaterThan(Date.now());

    const focus = (phase: string | null) =>
      http
        .post(`/monitoring/${USER}/guardian/focus`)
        .send(phase ? { phase, endsAt: new Date(Date.now() + 25 * MIN).toISOString() } : {})
        .expect(201);
    await focus('break');
    expect((await view()).passes[0].runningUntil).not.toBeNull();
    await focus('focus');
    const held = await view();
    expect(held).toMatchObject({ heldBy: 'focus', passes: [{ runningUntil: null, started: true }] });
    const refused = await http.post(`${lock}/passes/${held.passes[0].id}/start`).expect(400);
    expect((refused.body as { message: string }).message).toContain('sessão de foco');
    await focus(null);
    await http.post(`${lock}/passes/${held.passes[0].id}/start`).expect(201);
  });

  it('um contrato que vale agora também segura o passe', async () => {
    await http.post(`${lock}/free-pass`).send({ rewardId }).expect(201);
    await http
      .post(`/monitoring/${USER}/guardian/contracts`)
      .send({
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + 60 * MIN).toISOString(),
        categories: ['social'],
        waitMinutes: 10,
        weeklyExitLimit: 1,
        confirmed: true,
      })
      .expect(201);
    expect(await view()).toMatchObject({ heldBy: 'contract', passes: [{ runningUntil: null }] });
  });

  it('pausado no computador, o app sabe que nada é trancado; e a semana conta passes e emergências', async () => {
    await sync('?extension=on&paused=on');
    expect((await view()).guardian).toEqual({ connected: true, extension: true, paused: true });

    await http.post(`${lock}/free-pass`).send({ rewardId }).expect(201);
    // é o corpo que o Guardião manda, com o id dele junto
    await http
      .post(`${lock}/emergency`)
      .send({ clientEventId: 'trava-1', occurredAt: new Date().toISOString(), reason: 'Visita' })
      .expect(201);
    const week = await http.get(`/monitoring/${USER}/guardian/report?tzOffsetMinutes=0`).expect(200);
    expect((week.body as { lock: unknown }).lock).toEqual({
      passMinutes: 0,
      freePasses: 1,
      emergencies: 1,
    });
  });

  it('valida o que chega', async () => {
    await http.patch(lock).send({ dailyLimitMinutes: 1 }).expect(400);
    await http.post(`${lock}/free-pass`).send({ rewardId: 'x' }).expect(400);
    await http.post(`${lock}/passes/x/start`).expect(404);
    await http
      .post(`/rewards/${USER}`)
      .send({
        name: 'Docs',
        price: 1,
        minutes: 30,
        sources: [{ matchType: 'domain', pattern: 'docs.google.com' }],
      })
      .expect(400);
    await http.post(`${lock}/emergency`).send({ reason: 'Urgência' }).expect(201);
  });
});
