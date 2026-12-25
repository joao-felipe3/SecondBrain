/** Integração da Fase 15B: tipo de trabalho (ADR-026) e o aviso de tarefa vaga (item 16). */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;
/** Longe o bastante para o prazo não pesar na ordem do Plano do dia, em qualquer data. */
const DEADLINE = new Date(Date.now() + 90 * DAY).toISOString();

describe('Tipo de trabalho e tarefa vaga (Fase 15B)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('worktypes');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of ['projects', 'tasks', 'pomodoro_sessions', 'debriefs', 'pattern_choices']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const project = async (body: object = {}) => {
    const { body: saved } = await http
      .post('/projects')
      .send({
        name: 'TCC',
        description: 'x',
        color: '#8b4513',
        startDate: '2026-01-01',
        deadline: DEADLINE.slice(0, 10),
        plannedHours: 10,
        shortTermGoal: 'x',
        midTermGoal: 'x',
        longTermGoal: 'x',
        status: 'in-progress',
        ...body,
      })
      .expect(201);
    return saved as { _id: string; workType?: string };
  };
  const task = async (body: object) => {
    const { body: saved } = await http
      .post('/tasks')
      .send({ name: 'Ler', pomodorosPlanned: 1, deadline: DEADLINE, ...body })
      .expect(201);
    return saved as { _id: string; workType?: string };
  };
  let clock = 0;
  const work = (taskId: string | null, minutes: number) => {
    const startedAt = new Date(Date.now() - 2 * DAY + (clock += 1000));
    return conn.collection('pomodoro_sessions').insertOne({
      userId: USER,
      taskId,
      kind: 'focus',
      plannedSeconds: minutes * 60,
      actualSeconds: minutes * 60,
      completed: true,
      startedAt,
      endedAt: new Date(startedAt.getTime() + minutes * 60_000),
    });
  };
  const byType = async () => (await http.get('/mirror/load').expect(200)).body.byType as unknown;

  it('o projeto guarda, troca e limpa o tipo, e recusa um que não existe', async () => {
    const { _id, workType } = await project({ workType: 'writing' });
    expect(workType).toBe('writing');
    await http.patch(`/projects/${_id}`).send({ workType: 'dormir' }).expect(400);
    const { body: changed } = await http
      .patch(`/projects/${_id}`)
      .send({ workType: 'study' })
      .expect(200);
    expect(changed.workType).toBe('study');
    const { body: cleared } = await http.patch(`/projects/${_id}`).send({ workType: null }).expect(200);
    expect(cleared.workType).toBeUndefined();
  });

  it('a tarefa herda do projeto na hora, e a escolha dela pode ser desfeita', async () => {
    const { _id: projectId } = await project();
    const inherited = await task({ project: projectId });
    await work(inherited._id, 50);
    expect(await byType()).toEqual([{ type: null, minutes: 50 }]);
    // o tipo do projeto vale também para o que já foi feito
    await http.patch(`/projects/${projectId}`).send({ workType: 'writing' }).expect(200);
    expect(await byType()).toEqual([{ type: 'writing', minutes: 50 }]);
    await http.patch(`/tasks/${inherited._id}`).send({ workType: 'study' }).expect(200);
    expect(await byType()).toEqual([{ type: 'study', minutes: 50 }]);
    await http.patch(`/tasks/${inherited._id}`).send({ workType: null }).expect(200);
    expect(await byType()).toEqual([{ type: 'writing', minutes: 50 }]);
    await http.patch(`/tasks/${inherited._id}`).send({ workType: 'dormir' }).expect(400);
  });

  it('editar uma tarefa guarda também o critério de sucesso, o tipo de missão e o kit', async () => {
    const { _id } = await task({});
    const kit = [{ label: 'Fone', ready: true }];
    await http.patch(`/tasks/${_id}`).send({ successCriteria: 'Resumo pronto', kit }).expect(200);
    expect(await conn.collection('tasks').findOne({})).toMatchObject({
      successCriteria: 'Resumo pronto',
      kit,
    });
    await http.patch(`/tasks/${_id}`).send({ kind: 'upkeep', pillar: 'food' }).expect(200);
    expect(await conn.collection('tasks').findOne({})).toMatchObject({ kind: 'upkeep', pillar: 'food' });
  });

  it('soma por tipo só os últimos 7 dias; sem tarefa, ou com ela apagada, fica sem tipo', async () => {
    expect(await byType()).toEqual([]);
    const { _id: projectId } = await project({ workType: 'execution' });
    await work((await task({ project: projectId }))._id, 90);
    await work((await task({ project: projectId, kind: 'upkeep', pillar: 'order' }))._id, 20);
    await work(null, 30);
    await work('6650f0c2a1b2c3d4e5f60718', 10);
    const old = new Date(Date.now() - 12 * DAY);
    await conn.collection('pomodoro_sessions').insertOne({
      userId: USER,
      taskId: null,
      kind: 'focus',
      actualSeconds: 36_000,
      startedAt: old,
      endedAt: old,
    });
    expect(await byType()).toEqual([
      { type: 'execution', minutes: 90 },
      { type: null, minutes: 40 },
      { type: 'maintenance', minutes: 20 },
    ]);
  });

  it('as próximas ocorrências de um hábito mantêm o tipo escolhido', async () => {
    const { body: habit } = await http
      .post('/tasks/habit/create')
      .send({
        name: 'Escrever um pouco',
        pomodorosPlanned: 1,
        deadline: new Date().toISOString(),
        microTaskType: 'habit',
        recurringRule: { frequency: 'daily', interval: 1 },
        workType: 'writing',
      })
      .expect(201);
    expect(habit.workType).toBe('writing');
    await http.patch(`/tasks/${habit._id}/conclude`).expect(200);
    const rows = await conn.collection('tasks').find({ name: 'Escrever um pouco' }).toArray();
    expect(rows.length).toBeGreaterThan(2);
    expect(rows.map((row) => row.workType)).toEqual(rows.map(() => 'writing'));
  });

  it('o aviso de tarefa vaga só liga quando o motivo se repete, e "deixar pra lá" o desliga', async () => {
    const repeats = async () => (await http.get('/mirror/patterns/unclear').expect(200)).body.repeats;
    const talk = (days: number, bottleneck: string) =>
      conn.collection('debriefs').insertOne({
        userId: USER,
        taskId: `t${days}`,
        day: new Date(Date.now() - days * DAY).toISOString().slice(0, 10),
        skipped: false,
        bottleneck,
        worked: null,
        facts: { period: 1, taskKind: 'quest', tags: [], energy: null, vague: false },
      });
    for (const days of [1, 2, 3, 4]) await talk(days, 'fatigue');
    for (const days of [5, 6, 7]) await talk(days, 'unclear');
    expect(await repeats()).toBe(false);
    await talk(8, 'unclear');
    expect(await repeats()).toBe(true);
    await http.post('/mirror/patterns/dismiss').send({ key: 'unclear@any' }).expect(201);
    expect(await repeats()).toBe(false);
  });
});
