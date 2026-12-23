/** Integração da Fase 15B, Fatia 5: técnicas pessoais e retrato. */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import type { TechniqueView } from '@src/mirror/services/techniques.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;

describe('Técnicas e retrato (Fase 15B, Fatia 5)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('techniques');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(conn.models).map((model) => model.init()));
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of [
      'techniques',
      'self_profiles',
      'debriefs',
      'tasks',
      'pomodoro_sessions',
      'task_history',
    ]) {
      await conn.collection(name).deleteMany({});
    }
  });

  const add = async (body: object) =>
    (await http.post('/mirror/techniques').send(body).expect(201)).body as TechniqueView;
  const list = async () => (await http.get('/mirror/techniques').expect(200)).body as TechniqueView[];
  const task = async (extra: object = {}) =>
    (
      await http
        .post('/tasks')
        .send({ name: 'Integrais', pomodorosPlanned: 1, deadline: '2030-01-10T12:00:00.000Z', ...extra })
        .expect(201)
    ).body._id as string;
  const forTask = async (id: string) =>
    (await http.get(`/mirror/techniques/for-task/${id}`).expect(200)).body as TechniqueView[];

  it('cria, muda e apaga, só da própria pessoa', async () => {
    const mine = await add({ when: '  eu travar  ', action: 'faço um rascunho feio', tag: '#Escrita' });
    expect(mine).toMatchObject({
      when: 'eu travar',
      context: { type: 'tag', value: 'escrita' },
      fromPattern: null,
    });
    const path = `/mirror/techniques/${mine.id}`;
    const change = { when: 'eu travar', action: 'respiro fundo' };
    await http.patch(path).send(change).expect(200);
    expect(await list()).toMatchObject([
      { action: 'respiro fundo', context: { type: 'tag', value: 'escrita' } },
    ]);
    await http
      .patch(path)
      .send({ ...change, tag: '' })
      .expect(200);
    expect((await list())[0].context).toBeNull();
    await http.post('/mirror/techniques').send({ when: '     ', action: 'respiro' }).expect(400);
    await conn.collection('techniques').updateMany({}, { $set: { userId: 'outra-pessoa' } });
    expect(await list()).toEqual([]);
    await http.delete(path).expect(404);
    await http.patch(path).send(change).expect(404);
    await conn.collection('techniques').updateMany({}, { $set: { userId: USER } });
    await http.delete(path).expect(200);
    expect(await list()).toEqual([]);
  });

  it('sugere em tarefas parecidas, no máximo duas, e nada numa tarefa comum', async () => {
    await add({ when: 'eu travar em cálculo', action: 'refaço um exemplo', tag: 'cálculo' });
    for (const n of [1, 2]) await add({ when: `eu adiar ${n}`, action: 'faço 5 minutos' });
    expect(await forTask(await task())).toEqual([]);
    const math = await task({ themeTag: ['Cálculo'] });
    expect(await forTask(math)).toMatchObject([{ when: 'eu travar em cálculo' }]);
    await conn.collection('tasks').updateMany({}, { $set: { postponeCount: 2 } });
    expect(await forTask(math)).toHaveLength(2);
    await http.get('/mirror/techniques/for-task/6b2b29415cd53e45b2c6e52d').expect(404);
  });

  it('um padrão vira técnica uma vez só, ligada à situação dele', async () => {
    for (const days of [1, 2, 3, 4]) {
      await conn.collection('debriefs').insertOne({
        userId: USER,
        taskId: `t${days}`,
        day: new Date(Date.now() - days * DAY).toISOString().slice(0, 10),
        skipped: false,
        bottleneck: 'avoidance',
        facts: { period: 1, taskKind: 'quest', tags: [], energy: null, vague: false },
      });
    }
    const save = () => http.post('/mirror/patterns/technique').send({ key: 'avoidance@any' });
    const codes = (await Promise.all([save(), save()])).map((response) => response.status);
    expect(codes).toEqual([201, 201]);
    expect(await list()).toMatchObject([
      { fromPattern: 'avoidance@any', context: { type: 'any' }, when: 'eu estiver evitando começar' },
    ]);
    await http.post('/mirror/patterns/technique').send({ key: 'fatigue@any' }).expect(404);
  });

  it('as três respostas são opcionais, trocadas inteiras e só da própria pessoa', async () => {
    const said = async () => (await http.get('/mirror/portrait').expect(200)).body.said;
    const save = (body: object, status = 201) => http.post('/mirror/portrait').send(body).expect(status);
    expect(await said()).toBeNull();
    const full = { goal: ' Terminar o TCC ', limits: ['little-time'], bestTime: 'morning' };
    // dois toques seguidos não criam dois retratos
    await Promise.all([save(full), save(full)]);
    expect(await conn.collection('self_profiles').countDocuments()).toBe(1);
    expect(await said()).toEqual({ ...full, goal: 'Terminar o TCC' });
    await save({ bestTime: 'varies' });
    expect(await said()).toEqual({ goal: null, limits: [], bestTime: 'varies' });

    for (const bad of [
      { goal: 'x'.repeat(121) },
      { goal: { $ne: null } },
      { limits: ['inventado'] },
      { bestTime: { $gt: '' } },
      { userId: 'outra-pessoa' },
    ]) {
      await save(bad, 400);
    }
    await conn.collection('self_profiles').updateMany({}, { $set: { userId: 'outra-pessoa' } });
    expect(await said()).toBeNull();
    await save({ goal: '  ' });
    expect(await conn.collection('self_profiles').countDocuments()).toBe(1);
  });

  it('o retrato admite o que ainda não sabe e conta o que já viu', async () => {
    const portrait = async () => (await http.get('/mirror/portrait').expect(200)).body as object;
    expect(await portrait()).toMatchObject({
      bestPeriod: null,
      quality: null,
      freeMinutesPerDay: null,
      focusMinutesPerWeek: null,
      concluded: 0,
      postponed: 0,
    });
    const startedAt = new Date(Date.now() - 14 * DAY);
    await conn.collection('pomodoro_sessions').insertMany(
      Array.from({ length: 5 }, () => ({
        userId: USER,
        taskId: null,
        kind: 'focus',
        plannedSeconds: 7200,
        actualSeconds: 7200,
        completed: true,
        quality: 4,
        startedAt,
        endedAt: startedAt,
      })),
    );
    expect(await portrait()).toMatchObject({
      quality: { average: 4, count: 5 },
      focusMinutesPerWeek: 300,
      bestPeriod: { share: 1 },
    });
  });
});
