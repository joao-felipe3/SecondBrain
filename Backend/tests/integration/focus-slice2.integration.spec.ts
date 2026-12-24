import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as request from 'supertest';

jest.setTimeout(120_000);

describe('Fase 12 Fatia 2 (AppModule + MongoMemoryServer)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  const prevEnv = { ...process.env };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('cognitive-s2');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('../../src/app.module');
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    if (!['127.0.0.1', 'localhost'].includes(conn.host)) {
      await app.close();
      await mongo.stop();
      throw new Error(`Unsafe MongoDB host in test: ${conn.host}`);
    }
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    process.env = prevEnv;
  });

  it('bloqueia Maker em Quest profunda sem successCriteria e permite após informar', async () => {
    const userId = 'u-slice2-a';
    const created = await http
      .post('/tasks')
      .send({
        userId,
        name: 'Arquitetar módulo crítico',
        kind: 'quest',
        difficult: 4,
        pomodorosPlanned: 4,
      })
      .expect(201);

    const taskId = created.body._id ?? created.body.id;

    await http.post(`/pomodoro/sessions/${userId}/start`).send({ kind: 'maker', taskId }).expect(400);

    const allowed = await http
      .post(`/pomodoro/sessions/${userId}/start`)
      .send({
        kind: 'maker',
        taskId,
        successCriteria: 'Suite de testes passando',
      })
      .expect(201);

    expect(allowed.body.allowed).toBe(true);
    expect(allowed.body.successCriteria).toBe('Suite de testes passando');

    const fetched = await http.get(`/tasks/${taskId}`).expect(200);
    expect(fetched.body.successCriteria).toBe('Suite de testes passando');
  });

  it('calcula deep-work-today (4h) e sanitiza breakBlockedDomains nas settings', async () => {
    const userId = 'u-slice2-b';
    const now = new Date();
    // num fuso em que agora é meio-dia: logo depois da meia-noite, o foco que acabou há 5 min seria de ontem
    const tzOffsetMinutes = now.getUTCHours() * 60 + now.getUTCMinutes() - 12 * 60;
    const start1 = new Date(now.getTime() - 125 * 60_000).toISOString();
    const end1 = new Date(now.getTime() - 5 * 60_000).toISOString();

    await http
      .post(`/pomodoro/sessions/${userId}`)
      .send({
        kind: 'maker',
        taskId: 't-dw-1',
        plannedSeconds: 7200,
        actualSeconds: 7200,
        completed: true,
        startedAt: start1,
        endedAt: end1,
      })
      .expect(201);

    await http
      .post(`/pomodoro/sessions/${userId}`)
      .send({
        kind: 'maker',
        taskId: 't-dw-2',
        plannedSeconds: 7200,
        actualSeconds: 7200,
        completed: true,
        startedAt: start1,
        endedAt: end1,
      })
      .expect(201);

    const dw = await http
      .get(`/pomodoro/${userId}/deep-work-today`)
      .query({ tzOffsetMinutes: String(tzOffsetMinutes) })
      .expect(200);

    expect(dw.body.minutesToday).toBeGreaterThanOrEqual(240);
    expect(dw.body.targetMinutes).toBe(240);
    expect(dw.body.reachedFourHours).toBe(true);

    const patched = await http
      .patch(`/settings/${userId}`)
      .send({ breakBlockedDomains: ['HTTPS://Instagram.com/reels', 'x.com', 'x.com'] })
      .expect(200);

    expect(patched.body.breakBlockedDomains).toEqual(['instagram.com', 'x.com']);
  });
});
