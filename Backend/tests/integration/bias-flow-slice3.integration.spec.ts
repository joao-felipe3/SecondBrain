import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as request from 'supertest';

jest.setTimeout(120_000);

describe('Fase 12 Fatia 3 (AppModule + MongoMemoryServer)', () => {

  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  const prevEnv = { ...process.env };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('cognitive-s3');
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

  beforeEach(async () => {
    if (!['127.0.0.1', 'localhost'].includes(conn.host)) {
      throw new Error(`Refusing to clear non-local DB host: ${conn.host}`);
    }
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    process.env = prevEnv;
  });

  it('retorna flow-hints, calcula viés >= 3 amostras, aplica/reseta preferências e agrega timeline', async () => {
    const userId = 'u-slice3';

    await http
      .post('/tasks')
      .send({
        userId,
        name: 'Quest difícil ansiosa',
        kind: 'quest',
        difficult: 5,
        pomodorosPlanned: 4,
      })
      .expect(201);

    await http
      .post('/tasks')
      .send({
        userId,
        name: 'Tarefa curta entediante',
        kind: 'quest',
        difficult: 1,
        pomodorosPlanned: 1,
        pertExpectedMinutes: 10,
      })
      .expect(201);

    const flowRes = await http.get(`/tasks/${userId}/flow-hints`).expect(200);
    expect(flowRes.body.anxious.length).toBeGreaterThanOrEqual(1);
    expect(flowRes.body.bored.length).toBeGreaterThanOrEqual(1);

    const now = new Date();
    const s1 = new Date(now.getTime() - 40 * 60_000).toISOString();
    const e1 = new Date(now.getTime() - 5 * 60_000).toISOString();

    for (let i = 0; i < 3; i += 1) {
      const created = await http
        .post('/tasks')
        .send({
          userId,
          name: `Redação ${i + 1}`,
          difficult: 2,
          pomodorosPlanned: 1,
          themeTag: ['escrita'],
        })
        .expect(201);
      const tid = created.body._id ?? created.body.id;
      await http.patch(`/tasks/${tid}/conclude`).expect(200);
      await http
        .post(`/pomodoro/sessions/${userId}`)
        .send({
          kind: 'focus',
          taskId: tid,
          plannedSeconds: 1500,
          actualSeconds: 2100,
          completed: true,
          startedAt: s1,
          endedAt: e1,
        })
        .expect(201);
    }

    const biasRes = await http.get(`/tasks/${userId}/estimation-bias`).expect(200);
    expect(biasRes.body.categories).toHaveLength(1);
    expect(biasRes.body.categories[0].tag).toBe('escrita');
    expect(biasRes.body.categories[0].sampleSize).toBe(3);

    const applied = await http
      .post(`/tasks/${userId}/learned-preferences/apply`)
      .send({ tag: 'escrita', multiplier: biasRes.body.categories[0].suggestedMultiplier })
      .expect(201);
    expect(applied.body.tagMultipliers.escrita).toBe(biasRes.body.categories[0].suggestedMultiplier);

    const timelineRes = await http.get(`/chronicles/${userId}/timeline`).expect(200);
    expect(timelineRes.body.progressSummary.completedLast7Days).toBeGreaterThanOrEqual(3);
    expect(timelineRes.body.timeline.length).toBeGreaterThanOrEqual(3);

    const reset = await http.delete(`/tasks/${userId}/learned-preferences`).expect(200);
    expect(reset.body.tagMultipliers).toEqual({});
  });
});
