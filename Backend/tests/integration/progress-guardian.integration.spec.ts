/** Integração da Fase 15A, Fatia 4: o Guardião recebe os vínculos e devolve só tarefa, duração e horário. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import type { SuggestionView } from '@src/progress/services/suggestions.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const MIN = 60_000;

describe('Guardião como fonte de progresso (Fase 15A, Fatia 4)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('progress-guardian');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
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

  let now: number;
  beforeEach(async () => {
    // `settings` fica: um ouvinte atrasado do teste anterior a recriaria com os padrões, ao lado da deste teste
    const wiped = Object.values(conn.collections).filter((c) => c.collectionName !== 'settings');
    await Promise.all(wiped.map((c) => c.deleteMany({})));
    now = Date.now();
    await enable(true);
  });

  const enable = (guardian: boolean) =>
    http.patch(`/settings/${USER}`).send({ progressSources: { guardian } }).expect(200);
  const at = (minutes: number) => new Date(now + minutes * MIN).toISOString();
  const makeTask = async (name: string, extra: Record<string, unknown> = {}): Promise<string> =>
    (
      await http
        .post('/tasks')
        .send({ name, pomodorosPlanned: 2, deadline: at(1440), ...extra })
        .expect(201)
    ).body._id as string;
  const link = (taskId: string, kind: string, value: string) =>
    http.post(`/progress/tasks/${taskId}/links`).send({ kind, value });
  const synced = async () =>
    (await http.get(`/monitoring/${USER}/guardian/sync`).expect(200)).body.workLinks as unknown[];
  const span = async (taskId: string, from: number, to: number, active = to - from) =>
    (
      await http
        .post(`/progress/guardian/sessions?userId=${USER}`)
        .send({ taskId, startedAt: at(from), endedAt: at(to), activeSeconds: active * 60 })
        .expect(201)
    ).body.suggested as boolean;
  const pending = async () =>
    (
      await http
        .get(`/progress/suggestions?day=${new Date(now + 2 * 1440 * MIN).toISOString().slice(0, 10)}`)
        .expect(200)
    ).body as SuggestionView[];
  const answer = (id: string, action: string, body: object = {}) =>
    http.post(`/progress/suggestions/${id}/${action}`).send(body).expect(201);

  it('manda só os vínculos de tarefa aberta, e nada com a fonte desligada', async () => {
    const [a, done] = [await makeTask('A'), await makeTask('Feita')];
    await link(a, 'folder', 'C:\\App\\').expect(201);
    await link(a, 'app', 'Blender').expect(201);
    await link(a, 'repo', 'dono/app').expect(201);
    await link(a, 'app', 'chrome.exe').expect(400);
    await link(done, 'site', 'exemplo.com').expect(201);
    await http.post(`/tasks/${done}/concluded`).send({});
    await conn
      .collection('tasks')
      .updateOne({ name: 'Feita' }, { $set: { isConcluded: true, status: 'done' } });
    expect(await synced()).toEqual([
      { taskId: a, kind: 'folder', value: 'C:\\App' },
      { taskId: a, kind: 'app', value: 'blender.exe' },
    ]);
    await enable(false);
    expect(await synced()).toEqual([]);
    expect(await span(a, -60, -10)).toBe(false);
  });

  it('o mesmo alvo em várias tarefas vale para a única em andamento', async () => {
    const [a, b] = [await makeTask('A'), await makeTask('B')];
    await link(a, 'folder', 'C:\\App').expect(201);
    await link(b, 'folder', 'c:\\app').expect(201);
    await conn.collection('tasks').updateMany({}, { $set: { status: 'todo' } });
    expect(await synced()).toEqual([]);
    await conn.collection('tasks').updateOne({ name: 'B' }, { $set: { status: 'doing' } });
    expect(await synced()).toMatchObject([{ taskId: b }]);
  });

  it('o período cresce na mesma sugestão; repetido ou menor não muda nada', async () => {
    const task = await makeTask('A');
    expect(await span(task, -120, -110)).toBe(true);
    expect(await span(task, -120, -80, 35)).toBe(true);
    expect(await span(task, -120, -80, 35)).toBe(false);
    expect(await span(task, -120, -100)).toBe(false);
    expect(await pending()).toMatchObject([
      {
        minutes: 40,
        endedAt: at(-80),
        source: 'guardian',
        reason: '35 min de uso no que você vinculou à tarefa',
      },
    ]);
  });

  it('depois da resposta, só o tempo novo vira pergunta', async () => {
    const task = await makeTask('A');
    await span(task, -120, -80);
    await answer((await pending())[0].id, 'discard');
    expect(await span(task, -120, -80)).toBe(false);
    expect(await span(task, -120, -50)).toBe(true);
    expect(await pending()).toMatchObject([{ startedAt: at(-80), endedAt: at(-50) }]);

    // ajustada para menos: o pedaço que a pessoa tirou não volta
    await answer((await pending())[0].id, 'accept', { endedAt: at(-60) });
    expect(await span(task, -120, -50)).toBe(false);
    expect(await pending()).toEqual([]);
  });

  it('pouco uso, período quase vazio ou no futuro não vira pergunta', async () => {
    const task = await makeTask('A');
    expect(await span(task, -60, -56)).toBe(false);
    expect(await span(task, -60, -10, 20)).toBe(false);
    expect(await span(task, -10, 60)).toBe(false);
    expect(await pending()).toEqual([]);
  });

  it('o que o corpo traz a mais não é guardado', async () => {
    const task = await makeTask('A');
    await http
      .post('/progress/guardian/sessions')
      .send({
        taskId: task,
        startedAt: at(-60),
        endedAt: at(-10),
        activeSeconds: 3000,
        title: 'segredo',
        path: 'C:\\segredo',
      })
      .expect(201);
    const saved = await conn.collection('progress_suggestions').findOne({});
    expect(JSON.stringify(saved)).not.toContain('segredo');
  });
});
