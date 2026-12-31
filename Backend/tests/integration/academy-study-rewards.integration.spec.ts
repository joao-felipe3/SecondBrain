/**
 * Estudo da Academia no jogo. Sobe o `AppModule` inteiro contra um MongoDB em memória e registra sessões pela API.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';
const TASK = '6b1f66eefb42439544e06d51';
const settle = () => new Promise((r) => setTimeout(r, 500));

describe('Estudo da Academia rende no jogo', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let trackId: string;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('academy-rewards');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await settle();
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    const _id = new Types.ObjectId();
    trackId = String(_id);
    await conn.collection('study_tracks').insertOne({
      _id,
      userId: USER,
      title: 'Redes',
      topic: 'Redes',
      modules: [{ id: 'm1', title: 'TCP', objectives: [], status: 'available', order: 0 }],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  async function study(minutes: number, timedSeconds: number, endedAt = new Date()) {
    await http
      .post(`/academy/tracks/${trackId}/modules/m1/sessions`)
      .send({
        durationMinutes: minutes,
        timedSeconds,
        startedAt: new Date(endedAt.getTime() - minutes * 60_000).toISOString(),
        endedAt: endedAt.toISOString(),
      })
      .expect(201);
    await settle();
  }

  const entries = () => conn.collection('game_ledger').find({ userId: USER }).toArray();
  const focusEntries = async () => (await entries()).filter((e) => e.kind === 'focus-session');

  it('dá XP pelo tempo cronometrado, e não pelo que foi digitado', async () => {
    await study(120, 1500);
    const [entry, ...rest] = await focusEntries();
    expect(rest).toHaveLength(0);
    expect(entry.deltas.xp).toBe(15);
    expect(entry.meta).toMatchObject({ sessionKind: 'study', minutes: 25 });
  });

  it('não rende sem cronômetro nem com menos de 5 minutos', async () => {
    await study(25, 0);
    await study(25, 299);
    expect(await focusEntries()).toHaveLength(0);
  });

  it('não paga o mesmo tempo duas vezes', async () => {
    const endedAt = new Date();
    await study(25, 1500, endedAt);
    await study(25, 1500, endedAt);
    expect(await focusEntries()).toHaveLength(1);
  });

  it('não paga o estudo que o pomodoro já contou', async () => {
    const endedAt = new Date();
    await http
      .post(`/pomodoro/sessions/${USER}`)
      .send({
        kind: 'focus',
        taskId: TASK,
        plannedSeconds: 1500,
        actualSeconds: 1500,
        completed: true,
        startedAt: new Date(endedAt.getTime() - 1_500_000).toISOString(),
        endedAt: endedAt.toISOString(),
      })
      .expect(201);
    await settle();
    await study(25, 1500, endedAt);
    expect(await focusEntries()).toHaveLength(1);
  });

  it('anda a quest ativa da Aventura', async () => {
    await http.post(`/adventure/quest/${USER}`).send({ kind: 'gather', taskId: TASK }).expect(201);
    await study(25, 1500);
    const { body } = await http.get(`/adventure/state/${USER}`).expect(200);
    expect(body.focusDone).toBe(1);
  });
});
