/** Integração da Fase 15B, Fatia 2: a conversa curta no "Encerrar o dia". */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import type { Conversation } from '@src/mirror/services/debrief.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const MIN = 60_000;

describe('Conversa ao terminar (Fase 15B, Fatia 2)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('mirror');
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
    for (const name of ['pomodoro_sessions', 'task_history', 'effort_logs', 'tasks', 'debriefs']) {
      await conn.collection(name).deleteMany({});
    }
    await setting(true);
  });

  const setting = (debriefEnabled: boolean) =>
    http.patch(`/settings/${USER}`).send({ debriefEnabled }).expect(200);
  // as tarefas são montadas direto no banco: o que se testa aqui é a leitura, não o fluxo de concluir
  const day = '2026-03-10';
  const noon = Date.parse(`${day}T12:00:00.000Z`);
  const finished = async (
    name: string,
    minutes: number,
    extra: Record<string, unknown> = {},
  ): Promise<string> => {
    const created = await http
      .post('/tasks')
      .send({ name, pomodorosPlanned: 2, deadline: '2030-01-10T12:00:00.000Z' })
      .expect(201);
    const id = created.body._id as string;
    await conn
      .collection('tasks')
      .updateOne({ name }, { $set: { isConcluded: true, status: 'done', ...extra } });
    await conn.collection('task_history').insertOne({
      userId: USER,
      taskId: id,
      type: 'completed',
      at: new Date(noon + 300 * MIN),
      facts: { period: 2, taskKind: 'quest', tags: ['escrita'], energy: 40, vague: true },
    });
    if (minutes) {
      await conn.collection('pomodoro_sessions').insertOne({
        userId: USER,
        taskId: id,
        kind: 'focus',
        plannedSeconds: minutes * 60,
        actualSeconds: minutes * 60,
        completed: true,
        interruptions: [],
        startedAt: new Date(noon),
        endedAt: new Date(noon + minutes * MIN),
      });
    }
    return id;
  };
  const ask = async (on = day) =>
    (await http.get(`/mirror/conversation?day=${on}`).expect(200)).body
      .conversation as Conversation | null;
  const answer = (body: Record<string, unknown>) =>
    http.post('/mirror/conversation').send({ day, ...body });

  it('não propõe nada quando o dia seguiu o plano', async () => {
    await finished('No tempo', 55);
    expect(await ask()).toBeNull();
    expect(await ask('2026-03-09')).toBeNull();
  });

  it('escolhe uma só tarefa, a que mais passou do tempo, com até 3 perguntas', async () => {
    await finished('Adiada', 50, { postponeCount: 4 });
    const over = await finished('Estourou', 130);
    await finished('Manutenção', 300, { kind: 'upkeep' });
    const found = await ask();
    expect(found).toMatchObject({
      deviation: { time: 'over', postponed: false },
      questions: ['bottleneck', 'estimate', 'fix'],
      story: { task: { id: over, name: 'Estourou' }, minutes: 130, plannedMinutes: 50 },
    });
  });

  it('guarda só categorias, com a situação da conclusão, e não volta a perguntar no mesmo dia', async () => {
    await finished('Adiada', 50, { postponeCount: 4 });
    const taskId = await finished('Estourou', 130);
    await answer({ taskId, bottleneck: 'texto livre' }).expect(400);
    await answer({ taskId, bottleneck: 'unclear', estimate: 'harder', fix: 'split' }).expect(201);
    expect(await conn.collection('debriefs').findOne({ taskId })).toMatchObject({
      day,
      skipped: false,
      bottleneck: 'unclear',
      estimate: 'harder',
      fix: 'split',
      worked: null,
      minutes: 130,
      facts: { period: 2, tags: ['escrita'], vague: true },
    });
    expect(await ask()).toBeNull();
  });

  it('pular vale para o dia inteiro, e dois envios juntos guardam um só', async () => {
    const first = await finished('Estourou', 130);
    const second = await finished('Adiada', 50, { postponeCount: 4 });
    const codes = (await Promise.all([answer({ taskId: first }), answer({ taskId: second })]))
      .map((response) => response.status)
      .sort();
    expect(codes).toEqual([201, 409]);
    expect(await conn.collection('debriefs').find({}).toArray()).toMatchObject([{ skipped: true }]);
    expect(await ask()).toBeNull();
  });

  it('desligada nas configurações, não aparece; tarefa sem desvio não aceita resposta', async () => {
    const taskId = await finished('Estourou', 130);
    await setting(false);
    expect(await ask()).toBeNull();
    const calm = await finished('No tempo', 55);
    await answer({ taskId: calm, bottleneck: 'unclear' }).expect(400);
    await setting(true);
    expect((await ask())?.story.task.id).toBe(taskId);
  });

  it('concluir pelo app registra o momento e a situação', async () => {
    const { body } = await http
      .post('/tasks')
      .send({ name: 'De verdade', pomodorosPlanned: 1, deadline: '2030-01-10T12:00:00.000Z' })
      .expect(201);
    await http.patch(`/tasks/${body._id}/conclude`).expect((res) => {
      if (res.status >= 300) throw new Error(`${res.status} ${JSON.stringify(res.body)}`);
    });
    let row: Record<string, unknown> | null = null;
    for (let i = 0; i < 50 && !row; i += 1) {
      row = await conn.collection('task_history').findOne({ taskId: body._id, type: 'completed' });
      if (!row) await new Promise((done) => setTimeout(done, 100));
    }
    expect(row).toMatchObject({ userId: USER, facts: { taskKind: 'quest', vague: true } });
  });

  it('um desvio que foi só daquela vez não entra na conta das previsões', async () => {
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C']) ids.push(await finished(name, 130));
    const samples = async () =>
      (await http.get(`/tasks/${USER}/estimation-bias`).expect(200)).body.categories as Array<{
        sampleSize: number;
      }>;
    expect(await samples()).toMatchObject([{ sampleSize: 3 }]);
    await answer({ taskId: ids[0], estimate: 'one-off' }).expect(201);
    expect(await samples()).toEqual([]);
  });
});
