/**
 * Fase 17, item 42: a distribuição do dia, o peso e o exercício ficam no servidor, iguais em todo aparelho. Sobe o
 * `AppModule` contra um MongoDB em memória.
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const DAY = '2026-12-24';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('Dia e bem-estar no servidor', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('synced-day');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  describe('/day-layout', () => {
    const read = async (query = '') =>
      (await http.get(`/day-layout?date=${DAY}${query}`).expect(200)).body;
    const save = (body: object) => http.post('/day-layout').send({ day: DAY, ...body });

    it('distingue o dia nunca salvo do dia esvaziado, e guarda a ordem das missões', async () => {
      expect(await read()).toEqual({ day: DAY, placements: [], resumeAt: null, savedAt: null });

      const placements = [
        { taskId: 'z', window: 1 },
        { taskId: 'a', window: 0 },
        { taskId: 'm', window: 1 },
      ];
      await save({ placements, resumeAt: 600 }).expect(200);
      expect(await read()).toEqual({
        day: DAY,
        placements,
        resumeAt: 600,
        savedAt: expect.any(String),
      });

      await save({ placements: [] }).expect(200);
      expect(await read()).toMatchObject({
        placements: [],
        resumeAt: null,
        savedAt: expect.any(String),
      });
      expect(await conn.collection('day_layouts').countDocuments()).toBe(1);
      expect((await read('&userId=outra')).savedAt).toBeNull();
    });

    it('recusa dia ou janela inválidos', async () => {
      await http.get('/day-layout?date=hoje').expect(400);
      // um objeto no lugar do dia não pode virar filtro da consulta
      await http.get('/day-layout?date[$ne]=x').expect(400);
      await save({ day: { $ne: 'x' }, placements: [] }).expect(400);
      await save({ placements: [{ taskId: 'a', window: -1 }] }).expect(400);
      await save({}).expect(400);
    });
  });

  describe('/wellbeing', () => {
    const read = async () => (await http.get('/wellbeing').expect(200)).body;
    const now = Date.now();
    const weight = (id: string, value: number, daysAgo = 0) => ({
      id,
      at: now - daysAgo * DAY_MS,
      kind: 'weight',
      value,
    });

    it('guarda sem duplicar e devolve só o recente mais a primeira pesagem', async () => {
      expect(await read()).toEqual({ entries: [], settings: null });
      const run = { id: 'e1', at: now, kind: 'exercise', value: 30, activity: 'Corrida' };
      const entries = [weight('w3', 82), weight('w1', 80, 400), weight('w2', 81, 300), run];
      expect((await http.post('/wellbeing/entries').send({ entries }).expect(200)).body).toEqual({
        saved: 4,
      });
      expect((await http.post('/wellbeing/entries').send({ entries }).expect(200)).body).toEqual({
        saved: 0,
      });

      const { entries: kept } = await read();
      expect(kept.map((e: { id: string }) => e.id).sort()).toEqual(['e1', 'w1', 'w3']);
      expect(kept).toContainEqual(run);
    });

    it('guarda a preferência, recusa valor absurdo e apaga tudo', async () => {
      await http.post('/wellbeing/settings').send({ bodyFollowsLogs: true, baselineKg: 80 }).expect(204);
      expect((await read()).settings).toEqual({ bodyFollowsLogs: true, baselineKg: 80 });
      await http
        .post('/wellbeing/entries')
        .send({ entries: [weight('x', 5000)] })
        .expect(400);

      await http.delete('/wellbeing').expect(204);
      expect(await read()).toEqual({ entries: [], settings: null });
      expect(await conn.collection('wellbeing_entries').countDocuments()).toBe(0);
    });
  });
});
