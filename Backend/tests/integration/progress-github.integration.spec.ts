/** Integração da Fase 15A, Fatia 3: avisos simulados do GitHub viram sugestões, e o Golpe Crítico não muda. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { createHmac } from 'node:crypto';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GithubProgressService } from '@src/progress/services/github-progress.service';
import type { SuggestionView } from '@src/progress/services/suggestions.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const SECRET = 'segredo-de-teste';
const MIN = 60_000;

describe('GitHub como fonte de progresso (Fase 15A, Fatia 3)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  const running: Array<Promise<void>> = [];
  const secretBefore = process.env.GITHUB_WEBHOOK_SECRET;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('progress-github');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    process.env.GITHUB_WEBHOOK_SECRET = SECRET;
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
    const progress = app.get(GithubProgressService);
    const handle = progress.handle.bind(progress);
    jest.spyOn(progress, 'handle').mockImplementation((...args) => {
      const job = handle(...args);
      running.push(job);
      return job;
    });
  });

  afterAll(async () => {
    if (secretBefore === undefined) delete process.env.GITHUB_WEBHOOK_SECRET;
    else process.env.GITHUB_WEBHOOK_SECRET = secretBefore;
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

  const enable = (github: boolean) =>
    http.patch(`/settings/${USER}`).send({ progressSources: { github } }).expect(200);
  const at = (minutes: number) => new Date(now + minutes * MIN).toISOString();
  const makeTask = async (extra: Record<string, unknown> = {}): Promise<string> =>
    (
      await http
        .post('/tasks')
        .send({ name: 'Tela de login', pomodorosPlanned: 2, deadline: at(1440), ...extra })
        .expect(201)
    ).body._id as string;
  const link = (taskId: string, branch?: string) =>
    http
      .post(`/progress/tasks/${taskId}/links`)
      .send({ kind: 'repo', value: 'Dono/App', ...(branch ? { branch } : {}) })
      .expect(201);
  const repository = { full_name: 'Dono/App', owner: { login: 'dono' } };
  const send = async (event: string, body: object, signature?: string) => {
    const raw = JSON.stringify(body);
    const sent = await http
      .post('/webhooks/github')
      .set('content-type', 'application/json')
      .set('x-github-event', event)
      .set('x-github-delivery', `d-${Math.random()}`)
      .set(
        'x-hub-signature-256',
        signature ?? `sha256=${createHmac('sha256', SECRET).update(raw).digest('hex')}`,
      )
      .send(raw);
    // o ouvinte roda depois da resposta, e o quanto demora depende da máquina
    await new Promise((resolve) => setTimeout(resolve, 100));
    await Promise.all(running);
    return sent;
  };
  const push = (
    commits: Array<{ id: string; message: string; minutes: number }>,
    extra: Record<string, unknown> = {},
  ) =>
    send('push', {
      ref: 'refs/heads/main',
      after: commits[commits.length - 1].id,
      repository,
      sender: { login: 'dono' },
      commits: commits.map((c) => ({ id: c.id, message: c.message, timestamp: at(c.minutes) })),
      ...extra,
    });
  const merged = (pull: Record<string, unknown>, action = 'closed') =>
    send('pull_request', {
      action,
      repository,
      pull_request: {
        number: 7,
        merged: true,
        merged_at: at(-1),
        title: 'Login',
        body: '',
        user: { login: 'dono' },
        head: { ref: 'login' },
        ...pull,
      },
    });
  const pending = async () =>
    (
      await http
        .get(`/progress/suggestions?day=${new Date(now + 2 * 1440 * MIN).toISOString().slice(0, 10)}`)
        .expect(200)
    ).body as SuggestionView[];

  it('a fonte só aparece como pronta com o segredo do webhook', async () => {
    const ready = async () =>
      (await http.get('/progress/sources')).body.find((s: { id: string }) => s.id === 'github').ready;
    expect(await ready()).toBe(true);
    delete process.env.GITHUB_WEBHOOK_SECRET;
    expect(await ready()).toBe(false);
    process.env.GITHUB_WEBHOOK_SECRET = SECRET;
  });

  it('commit com o id sugere o tempo e o passo citado, e nada muda antes do aceite', async () => {
    const taskId = await makeTask({
      checklist: [
        { item: 'Validar o formulário', completed: false, order: 0 },
        { item: 'Escrever os testes', completed: false, order: 1 },
      ],
    });
    await link(taskId);
    await push([
      { id: 'a1', message: `começa a tela ${taskId}`, minutes: -80 },
      { id: 'a2', message: `validar o formulario (${taskId})`, minutes: -40 },
    ]);
    const found = await pending();
    expect(found.map((s) => s.kind).sort()).toEqual(['session', 'step']);
    expect(found.find((s) => s.kind === 'session')).toMatchObject({
      minutes: 70,
      startedAt: at(-110),
      endedAt: at(-40),
      task: { id: taskId },
    });
    const step = found.find((s) => s.kind === 'step')!;
    expect(step.step).toBe('Validar o formulário');
    expect(step.reason).not.toContain(taskId);
    expect(await conn.collection('pomodoro_sessions').countDocuments()).toBe(0);
  });

  it('desligada, ou com assinatura errada, não guarda nada', async () => {
    const taskId = await makeTask();
    await link(taskId);
    const bad = await send('push', { repository, commits: [] }, 'sha256=00');
    expect(bad.status).toBe(401);
    await enable(false);
    await push([{ id: 'b1', message: `x ${taskId}`, minutes: -10 }]);
    expect(await conn.collection('progress_suggestions').countDocuments()).toBe(0);
  });

  it('um envio por commit não pergunta duas vezes pelo mesmo tempo, nem depois de descartar', async () => {
    const taskId = await makeTask();
    await link(taskId);
    await push([{ id: 'c1', message: 'um', minutes: -40 }]);
    const [first] = await pending();
    await http.post(`/progress/suggestions/${first.id}/discard`).expect(201);
    await push([{ id: 'c2', message: 'dois', minutes: -20 }]);
    expect(await pending()).toMatchObject([{ startedAt: at(-40), endedAt: at(-20), minutes: 20 }]);
  });

  it('id de tarefa de outro repositório não conta', async () => {
    const other = await makeTask();
    await push([{ id: 'd1', message: `x ${other}`, minutes: -10 }]);
    expect(await pending()).toEqual([]);
  });

  it('a branch vinculada decide; em dúvida, ou de outra pessoa, não pergunta', async () => {
    const [a, b] = [await makeTask({ name: 'A' }), await makeTask({ name: 'B' })];
    await link(a, 'login');
    await link(b);
    await push([{ id: 'e1', message: 'x', minutes: -100 }], { ref: 'refs/heads/login' });
    expect((await pending()).map((s) => s.task.id)).toEqual([a]);
    await push([{ id: 'e2', message: 'x', minutes: -50 }], { sender: { login: 'colega' } });
    expect(await pending()).toHaveLength(1);
    await link(a);
    await push([{ id: 'e3', message: 'x', minutes: -5 }]);
    expect(await pending()).toHaveLength(1);
  });

  it('PR aceito sugere concluir a tarefa; aceitar conclui', async () => {
    const taskId = await makeTask();
    await link(taskId, 'login');
    expect((await merged({ merged: false })).body).toEqual({ ignored: true, event: 'pull_request' });
    expect((await merged({})).body).toEqual({ ignored: false, event: 'pull_request' });
    await merged({}); // reenvio
    const found = await pending();
    expect(found).toMatchObject([{ kind: 'task', reason: 'PR #7 aceito: “Login”' }]);
    await http.post(`/progress/suggestions/${found[0].id}/accept`).send({}).expect(201);
    const task = await conn.collection('tasks').findOne({ name: 'Tela de login' });
    expect(task?.isConcluded).toBe(true);
  });

  it('com passo aberto, aceitar é recusado e a sugestão continua esperando', async () => {
    const taskId = await makeTask({
      checklist: [{ item: 'Escrever os testes', completed: false, order: 0 }],
    });
    await link(taskId, 'login');
    await merged({});
    const [{ id }] = await pending();
    const { body } = await http.post(`/progress/suggestions/${id}/accept`).send({}).expect(409);
    expect(body.message).toContain('Checklist incompleto: 0/1');
    expect((await pending()).map((s) => s.id)).toEqual([id]);

    await http.patch(`/tasks/${taskId}/checklist/0`).send({ completed: true }).expect(200);
    await http.post(`/progress/suggestions/${id}/accept`).send({}).expect(201);
    expect((await conn.collection('tasks').findOne({ name: 'Tela de login' }))?.isConcluded).toBe(true);
  });

  it('PR que cita um passo sugere só o passo, uma vez mesmo se o commit já citou', async () => {
    const taskId = await makeTask({
      checklist: [
        { item: 'Validar o formulário', completed: false, order: 0 },
        { item: 'Escrever os testes', completed: false, order: 1 },
      ],
    });
    await link(taskId, 'login');
    await push([{ id: 'f1', message: 'validar o formulário', minutes: -10 }], {
      ref: 'refs/heads/login',
      forced: true,
    });
    await merged({ title: 'Validar o formulário' });
    expect((await pending()).map((s) => s.kind)).toEqual(['step']);
  });

  it('o Golpe Crítico sai uma vez por push, e nem o PR nem o aceite dão outro', async () => {
    const project = (
      await http
        .post('/projects')
        .send({
          name: 'App',
          description: 'teste',
          color: '#884422',
          startDate: at(-1440),
          deadline: at(14400),
          plannedHours: 10,
          shortTermGoal: 'curto',
          midTermGoal: 'médio',
          longTermGoal: 'longo',
          status: 'active',
          experience: 0,
          reward: 0,
          githubRepo: 'Dono/App',
        })
        .expect(201)
    ).body._id as string;
    const taskId = await makeTask({
      project,
      checklist: [{ item: 'Validar o formulário', completed: false, order: 0 }],
    });
    await conn.collection('rpg_entities').deleteMany({});
    await conn.collection('rpg_entities').insertOne({
      kind: 'encounter',
      userId: USER,
      taskId,
      projectId: project,
      monsterName: 'Alvo',
      narrativeTitle: 'Alvo',
      status: 'active',
      maxHp: 1000,
      currentHp: 1000,
    });
    const hit = await push([{ id: 'g1', message: `validar o formulário ${taskId}`, minutes: -10 }]);
    expect(hit.body).toMatchObject({ applied: true, damage: 200 });
    await merged({ body: `Fecha ${taskId}` });
    const ids = (await pending()).map((s) => s.id).reverse(); // concluir fica por último em qualquer ordem
    expect(ids).toHaveLength(3);
    const answer = await http.post('/progress/suggestions/accept').send({ ids }).expect(201);
    expect(answer.body.failed).toEqual([]);
    await new Promise((resolve) => setTimeout(resolve, 500)); // os ouvintes da conclusão
    expect(await conn.collection('critical_strike_logs').countDocuments()).toBe(1);
  });
});
