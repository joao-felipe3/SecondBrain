/** Integração da Fase 15B, Fatia 1: diário de treino, nota da sessão e história da tarefa. */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import type { JournalPage, TaskStory } from '@src/journal/services/journal.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;
const MIN = 60_000;

describe('Diário de treino (Fase 15B, Fatia 1)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('journal');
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

  // meio-dia UTC de um dia fixo do passado: nenhum teste depende da hora em que roda
  const noon = Date.parse('2026-03-10T12:00:00.000Z');
  beforeEach(async () => {
    for (const name of ['pomodoro_sessions', 'task_history', 'effort_logs', 'tasks']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const makeTask = async (extra: Record<string, unknown> = {}): Promise<string> =>
    (
      await http
        .post('/tasks')
        .send({
          name: 'Escrever o relatório',
          pomodorosPlanned: 4,
          deadline: '2030-01-10T12:00:00.000Z',
          ...extra,
        })
        .expect(201)
    ).body._id as string;
  const session = async (extra: Record<string, unknown> = {}): Promise<string> => {
    const { insertedId } = await conn.collection('pomodoro_sessions').insertOne({
      userId: USER,
      taskId: null,
      kind: 'focus',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      switchReason: null,
      interruptions: [],
      startedAt: new Date(noon),
      endedAt: new Date(noon + 25 * MIN),
      ...extra,
    });
    return String(insertedId);
  };
  const page = async (to = '2026-03-10') =>
    (await http.get(`/journal?to=${to}`).expect(200)).body as JournalPage;
  const rate = (id: string, quality: unknown) =>
    http.patch(`/journal/sessions/${id}/quality`).send({ quality });

  it('mostra trabalho com e sem cronômetro, sem as pausas, com esforço e interrupções', async () => {
    const taskId = await makeTask();
    await session({ taskId, interruptions: [{ at: new Date(noon), reason: 'person' }] });
    await session({ kind: 'short-break', actualSeconds: 300 });
    await session({
      kind: 'tracked',
      actualSeconds: 600,
      startedAt: new Date(noon + 60 * MIN),
      endedAt: new Date(noon + 70 * MIN),
    });
    await session({ userId: 'outra-pessoa' });
    await conn
      .collection('effort_logs')
      .insertOne({ userId: USER, taskId, type: 'done', day: '2026-03-10', rpe: 7 });
    const { entries, next } = await page();
    expect(next).toBeNull();
    expect(entries).toMatchObject([
      { kind: 'tracked', timed: false, minutes: 10, task: null, ratable: false, rpe: null },
      {
        kind: 'focus',
        timed: true,
        minutes: 25,
        day: '2026-03-10',
        task: { id: taskId, name: 'Escrever o relatório' },
        interruptions: 1,
        rpe: 7,
        quality: null,
        ratable: true,
      },
    ]);
  });

  it('mostra o que foi anotado ao terminar e devolve o próximo passo mais recente da tarefa', async () => {
    const taskId = await makeTask();
    const nextStep = async (id: string) =>
      (await http.get(`/pomodoro/${USER}/tasks/${id}/next-step`).expect(200)).body.nextStep;
    expect(await nextStep(taskId)).toBeNull();
    const early = { startedAt: new Date(noon - DAY), endedAt: new Date(noon - DAY + 60 * MIN) };
    await session({ taskId, ...early, debrief: { nextStep: 'antigo' } });
    await session({ taskId, debrief: { nextStep: 'Abrir a seção 3', intrusions: ['e-mail'] } });
    await session({
      taskId,
      startedAt: new Date(noon + 60 * MIN),
      endedAt: new Date(noon + 85 * MIN),
      debrief: { progress: 'Fechei a tabela' },
    });
    await session({ taskId, userId: 'outra-pessoa', debrief: { nextStep: 'de outra pessoa' } });

    expect((await page()).entries.map((entry) => entry.notes)).toEqual([
      { progress: 'Fechei a tabela', nextStep: null, blocker: null },
      { progress: null, nextStep: 'Abrir a seção 3', blocker: null },
      { progress: null, nextStep: 'antigo', blocker: null },
    ]);
    expect(await nextStep(taskId)).toEqual({
      text: 'Abrir a seção 3',
      at: new Date(noon + 25 * MIN).toISOString(),
    });
  });

  it('vem uma semana por vez e pula semanas vazias', async () => {
    await session();
    await session({ startedAt: new Date(noon - 40 * DAY), endedAt: new Date(noon - 40 * DAY + MIN) });
    const first = await page();
    expect(first).toMatchObject({ from: '2026-03-04', to: '2026-03-10', next: '2026-01-29' });
    expect(first.entries).toHaveLength(1);
    const second = await page(first.next!);
    expect(second.entries).toHaveLength(1);
    expect(second.next).toBeNull();
    await http.get('/journal?to=ontem').expect(400);
  });

  it('a nota vai de 1 a 5, pode ser apagada e só vale em sessão de 25 min da própria pessoa', async () => {
    const id = await session();
    await rate(id, 4).expect(200);
    expect((await page()).entries[0].quality).toBe(4);
    await rate(id, null).expect(200);
    expect((await page()).entries[0].quality).toBeNull();
    for (const bad of [0, 6, 2.5, 'boa', undefined]) await rate(id, bad).expect(400);
    await rate(await session({ actualSeconds: 1499 }), 3).expect(404);
    await rate(await session({ kind: 'long-break' }), 3).expect(404);
    await rate(await session({ userId: 'outra-pessoa' }), 3).expect(404);
  });

  it('a história da tarefa junta criação, início, pausas, adiamentos e conclusão', async () => {
    const taskId = await makeTask();
    await http.patch(`/tasks/${taskId}`).send({ deadline: '2030-01-12T12:00:00.000Z' }).expect(200);
    await session({ taskId, completed: false, actualSeconds: 600 });
    await session({
      taskId,
      startedAt: new Date(noon + 45 * MIN),
      endedAt: new Date(noon + 70 * MIN),
    });
    await session({
      taskId,
      startedAt: new Date(noon + DAY),
      endedAt: new Date(noon + DAY + 25 * MIN),
    });
    const read = async () => (await http.get(`/journal/tasks/${taskId}`).expect(200)).body as TaskStory;
    let story = await read();
    // o adiamento é guardado por um ouvinte, depois da resposta
    for (let i = 0; i < 50 && !story.postpones.length; i += 1) {
      await new Promise((done) => setTimeout(done, 100));
      story = await read();
    }
    expect(story).toMatchObject({
      task: { id: taskId, name: 'Escrever o relatório' },
      startedAt: new Date(noon).toISOString(),
      concludedAt: null,
      plannedMinutes: 100,
      minutes: 60,
      sessions: 3,
      days: 2,
      stopped: 1,
      pauses: { count: 1, minutes: 20 },
      postponeCount: 1,
      postpones: [{ from: '2030-01-10T12:00:00.000Z', to: '2030-01-12T12:00:00.000Z' }],
    });
    expect(story.createdAt).not.toBeNull();
    await http.get('/journal/tasks/6b2b29415cd53e45b2c6e52d').expect(404);
  });
});
