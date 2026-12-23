/** Integração da Fase 15B, Fatia 3: padrões, regra confirmada e o que tem ajudado. */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import type { PatternsView } from '@src/mirror/services/patterns.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;

describe('Padrões do Espelho (Fase 15B, Fatia 3)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('patterns');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of ['debriefs', 'task_history', 'if_then_rules', 'pattern_choices']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const facts = (extra: object = {}) => ({
    period: 1,
    taskKind: 'quest',
    tags: [],
    energy: null,
    vague: false,
    ...extra,
  });
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const talk = (days: number, extra: object = {}) =>
    conn.collection('debriefs').insertOne({
      userId: USER,
      taskId: `t${days}`,
      day: ago(days).toISOString().slice(0, 10),
      skipped: false,
      bottleneck: 'interruptions',
      worked: null,
      facts: facts(),
      ...extra,
    });
  const moment = (type: string, taskId: string, days: number, extra: object = {}) =>
    conn
      .collection('task_history')
      .insertOne({ userId: USER, taskId, type, at: ago(days), facts: facts(extra) });
  const view = async () => (await http.get('/mirror/patterns').expect(200)).body as PatternsView;
  const rules = () => conn.collection('if_then_rules').find({}).toArray();

  it('sem histórico, diz em quanto se baseia e não inventa padrão', async () => {
    expect(await view()).toEqual({
      windowDays: 30,
      minCount: 4,
      conversations: 0,
      patterns: [],
      helped: [],
    });
  });

  it('propõe a regra, que só passa a existir com a confirmação, uma vez só', async () => {
    for (const days of [1, 2, 3, 4]) await talk(days, { worked: 'silence' });
    await talk(40);
    await talk(5, { skipped: true, bottleneck: null });
    const found = await view();
    expect(found).toMatchObject({
      conversations: 4,
      patterns: [{ key: 'interruptions@any', count: 4, total: 4, ruleActive: false }],
      helped: [{ way: 'silence', count: 4 }],
    });
    expect(await rules()).toHaveLength(0);
    const { key } = found.patterns[0];
    await http.post('/mirror/patterns/rule').send({ key }).expect(201);
    await http.post('/mirror/patterns/rule').send({ key }).expect(201);
    expect(await rules()).toMatchObject([
      { userId: USER, enabled: true, trigger: { type: 'focus-interrupted' } },
    ]);
    expect((await view()).patterns[0].ruleActive).toBe(true);
    // apagada na Torre de Vigília, a regra volta a ser só uma proposta
    await conn.collection('if_then_rules').deleteMany({});
    expect((await view()).patterns[0].ruleActive).toBe(false);
  });

  it('deixar pra lá esconde o padrão; padrão que não existe não vira regra', async () => {
    for (const days of [1, 2, 3, 4]) await talk(days);
    await http.post('/mirror/patterns/dismiss').send({ key: 'interruptions@any' }).expect(201);
    expect((await view()).patterns).toEqual([]);
    await http.post('/mirror/patterns/rule').send({ key: 'fatigue@any' }).expect(404);
    await http
      .post('/mirror/patterns/rule')
      .send({ key: { $ne: null } })
      .expect(400);
    expect(await rules()).toHaveLength(0);
  });

  it('mostra 6 por vez, e um dispensado dá lugar ao seguinte', async () => {
    const tags = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    for (const days of [1, 2, 3, 4]) await talk(days, { facts: facts({ tags }) });
    for (const days of [5, 6, 7, 8]) await talk(days, { bottleneck: 'fatigue' });
    const first = (await view()).patterns.map((pattern) => pattern.key);
    expect(first).toHaveLength(6);
    await http.post('/mirror/patterns/dismiss').send({ key: first[0] }).expect(201);
    const next = (await view()).patterns.map((pattern) => pattern.key);
    expect(next).toHaveLength(6);
    expect(next).not.toContain(first[0]);
  });

  it('compara os adiamentos com as conclusões, contando a mesma tarefa uma vez por dia', async () => {
    for (const days of [1, 2, 3]) await moment('postponed', 'a', days, { vague: true });
    for (let i = 0; i < 3; i += 1) await moment('postponed', 'a', 1, { vague: true });
    for (const id of ['x', 'y', 'z', 'w', 'v']) await moment('completed', id, 2);
    expect((await view()).patterns).toEqual([]);
    await moment('postponed', 'b', 1, { vague: true });
    expect((await view()).patterns).toMatchObject([{ key: 'postponed@vague', count: 4, total: 4 }]);
  });
});
