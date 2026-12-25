/** Integração da Fase 15A, Fatia 1: vínculos das tarefas e sugestões de progresso (ADR-024). */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import {
  SuggestionsService,
  type Proposal,
  type SuggestionView,
} from '@src/progress/services/suggestions.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const MIN = 60_000;
const ledger = 'game_ledger';

describe('Progresso automático, Fatia 1 (Fase 15A)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let service: SuggestionsService;
  const generateContent = jest.fn();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('progress-s1');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue({ generateContent })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
    service = app.get(SuggestionsService);
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  let now: number;
  beforeEach(async () => {
    generateContent.mockReset().mockResolvedValue('[]');
    // `settings` fica: um ouvinte atrasado do teste anterior a recriaria com os padrões, ao lado da deste teste
    const wiped = Object.values(conn.collections).filter((c) => c.collectionName !== 'settings');
    await Promise.all(wiped.map((c) => c.deleteMany({})));
    now = Date.now();
    await enable('github', 'guardian');
  });

  const enable = (...sources: string[]) =>
    http
      .patch(`/settings/${USER}`)
      .send({ progressSources: Object.fromEntries(sources.map((s) => [s, true])) })
      .expect(200);
  const at = (minutes: number) => new Date(now + minutes * MIN);
  const day = () =>
    at(2 * 24 * 60)
      .toISOString()
      .slice(0, 10);
  const makeTask = async (extra: Record<string, unknown> = {}): Promise<string> =>
    (
      await http
        .post('/tasks')
        .send({ name: 'Escrever o módulo', pomodorosPlanned: 4, deadline: at(1440), ...extra })
        .expect(201)
    ).body._id as string;
  const getTask = async (id: string) =>
    (await conn.collection('tasks').find().toArray()).find((t) => String(t._id) === id)!;
  const session = (taskId: string, from: number, to: number, key = `s:${from}`): Proposal => ({
    kind: 'session',
    source: 'guardian',
    evidenceKey: key,
    taskId,
    confidence: 0.8,
    reason: 'Tempo na pasta do projeto',
    startedAt: at(from),
    endedAt: at(to),
  });
  const pending = async () =>
    (await http.get(`/progress/suggestions?day=${day()}`).expect(200)).body as SuggestionView[];
  const sessions = () => conn.collection('pomodoro_sessions').find().sort({ startedAt: 1 }).toArray();
  const timed = (taskId: string, from: number, to: number) =>
    http
      .post(`/pomodoro/sessions/${USER}`)
      .send({
        kind: 'focus',
        taskId,
        plannedSeconds: 1500,
        actualSeconds: (to - from) * 60,
        completed: true,
        startedAt: at(from),
        endedAt: at(to),
      })
      .expect(201);

  describe('sugestões', () => {
    it('fonte desligada não sugere nada, e a mesma evidência entra uma vez só', async () => {
      const taskId = await makeTask();
      await http
        .patch(`/settings/${USER}`)
        .send({ progressSources: { guardian: false } })
        .expect(200);
      expect(await service.propose(USER, session(taskId, -60, -10))).toBe(false);
      await enable('guardian');
      const both = await Promise.all([
        service.propose(USER, session(taskId, -60, -10)),
        service.propose(USER, session(taskId, -60, -10)),
      ]);
      expect(both.filter(Boolean)).toHaveLength(1);
      expect(await pending()).toHaveLength(1);
    });

    it('nada muda na tarefa antes do aceite', async () => {
      const taskId = await makeTask();
      const before = await getTask(taskId);
      await service.propose(USER, session(taskId, -60, -10));
      expect(await getTask(taskId)).toEqual(before);
      expect(await sessions()).toHaveLength(0);
    });

    it('sessão aceita conta tempo e progresso, e rende só metade do XP de foco', async () => {
      const taskId = await makeTask();
      await service.propose(USER, session(taskId, -60, -10));
      const [row] = await pending();
      expect(row).toMatchObject({ kind: 'session', minutes: 50, task: { id: taskId } });
      await http.post(`/progress/suggestions/${row.id}/accept`).send({}).expect(201);

      const [saved] = await sessions();
      expect(saved).toMatchObject({ kind: 'tracked', taskId, actualSeconds: 3000, completed: true });
      expect((await getTask(taskId)).pomodorosDid).toBe(2);
      await new Promise((done) => setTimeout(done, 200));
      const entries = await conn.collection(ledger).find({ 'meta.taskId': taskId }).toArray();
      expect(entries).toHaveLength(1);
      // 50 min de foco dariam 30
      expect(entries[0]).toMatchObject({ kind: 'bonus', deltas: { xp: 15 } });
      expect(entries[0].deltas.coins ?? 0).toBe(0);
      expect(await pending()).toEqual([]);
      await http.post(`/progress/suggestions/${row.id}/accept`).send({}).expect(404);
    });

    it('não conta duas vezes o tempo que o cronômetro já registrou', async () => {
      const taskId = await makeTask();
      await service.propose(USER, session(taskId, -100, -10));
      await timed(taskId, -70, -45);
      const [row] = await pending();
      expect(row.minutes).toBe(65);
      await http.post(`/progress/suggestions/${row.id}/accept`).send({}).expect(201);
      const tracked = (await sessions()).filter((s) => s.kind === 'tracked');
      expect(tracked.map((s) => s.actualSeconds / 60)).toEqual([30, 35]);
    });

    it('duas sugestões do mesmo horário aceitas juntas contam o tempo uma vez', async () => {
      const taskId = await makeTask();
      await service.propose(USER, session(taskId, -60, -20, 'a'));
      await service.propose(USER, session(taskId, -40, -10, 'b'));
      const [fused, ...others] = await pending();
      expect(others).toEqual([]);
      const { ids } = fused;
      expect(ids).toHaveLength(2);
      const { body } = await http.post('/progress/suggestions/accept').send({ ids }).expect(201);
      expect(body).toEqual({ accepted: ids, failed: [] });
      const total = (await sessions()).reduce((sum, s) => sum + (s.actualSeconds as number), 0);
      expect(total / 60).toBe(50);
    });

    it('horário já registrado por inteiro some sozinho; curto demais nem entra', async () => {
      const taskId = await makeTask();
      await service.propose(USER, session(taskId, -40, -20));
      await timed(taskId, -45, -15);
      expect(await pending()).toEqual([]);
      expect(await service.propose(USER, session(taskId, -44, -16, 'x'))).toBe(false);
      expect(await service.propose(USER, session(taskId, -10, -7, 'y'))).toBe(false);
    });

    it('a pessoa pode ajustar o horário e a tarefa, e o proposto fica guardado', async () => {
      const [taskId, other] = [await makeTask(), await makeTask({ name: 'Outra' })];
      await service.propose(USER, session(taskId, -60, -10));
      const [row] = await pending();
      const url = `/progress/suggestions/${row.id}/accept`;
      await http
        .post(url)
        .send({ startedAt: at(-5), endedAt: at(-30) })
        .expect(400);
      await http
        .post(url)
        .send({ endedAt: at(60) })
        .expect(400);
      await http
        .post(url)
        .send({ taskId: other, endedAt: at(-30) })
        .expect(201);
      expect((await sessions())[0]).toMatchObject({ taskId: other, actualSeconds: 1800 });
      const saved = await conn.collection('progress_suggestions').findOne({});
      expect(saved).toMatchObject({ status: 'edited', taskId: other, proposed: { taskId } });
    });

    it('passo e conclusão passam pelo caminho das tarefas', async () => {
      const taskId = await makeTask({
        checklist: [
          { item: 'Schema', completed: false, order: 0 },
          { item: 'Rota', completed: false, order: 1 },
        ],
      });
      const base = { source: 'github', taskId, confidence: 0.9, reason: 'Commit', occurredAt: at(-5) };
      await service.propose(USER, {
        ...base,
        kind: 'step',
        step: 'Rota',
        evidenceKey: 'c1',
      } as Proposal);
      await service.propose(USER, {
        ...base,
        kind: 'step',
        step: 'Nada',
        evidenceKey: 'c2',
      } as Proposal);
      await service.propose(USER, { ...base, kind: 'task', evidenceKey: 'pr1' } as Proposal);
      const rows = await pending();
      expect(rows.map((r) => r.kind)).toEqual(['step', 'task']);
      await http.post(`/progress/suggestions/${rows[0].id}/accept`).send({}).expect(201);
      const { checklist } = await getTask(taskId);
      expect(checklist.map((c: { completed: boolean }) => c.completed)).toEqual([false, true]);
      // com o outro passo aberto, ainda não conclui (Fase 2, requisito 5)
      await http.post(`/progress/suggestions/${rows[1].id}/accept`).send({}).expect(409);
      await http.patch(`/tasks/${taskId}/checklist/0`).send({ completed: true }).expect(200);
      await http.post(`/progress/suggestions/${rows[1].id}/accept`).send({}).expect(201);
      expect(await getTask(taskId)).toMatchObject({ isConcluded: true, status: 'done' });
    });

    it('descartar não muda nada e não volta; sem resposta em 7 dias, expira', async () => {
      const taskId = await makeTask();
      await service.propose(USER, session(taskId, -60, -30, 'a'));
      await service.propose(USER, session(taskId, -25, -5, 'b'));
      const [first] = await pending();
      await http.post(`/progress/suggestions/${first.id}/discard`).expect(201);
      expect(await service.propose(USER, session(taskId, -60, -30, 'a'))).toBe(false);
      expect(await pending()).toHaveLength(1);
      expect(await service.pending(USER, day(), at(8 * 24 * 60))).toEqual([]);
      expect(await sessions()).toHaveLength(0);
    });
  });

  describe('vínculos', () => {
    const linksOf = async (taskId: string) =>
      (await http.get(`/progress/tasks/${taskId}/links`).expect(200)).body;
    const add = (taskId: string, body: Record<string, unknown>) =>
      http.post(`/progress/tasks/${taskId}/links`).send(body);

    it('vincula à mão, num formato só, e remove', async () => {
      const taskId = await makeTask();
      const { body } = await add(taskId, {
        kind: 'repo',
        value: 'https://github.com/Dono/App',
        branch: 'feat/x',
      }).expect(201);
      expect(body).toMatchObject({ kind: 'repo', value: 'dono/app', branch: 'feat/x' });
      await add(taskId, { kind: 'repo', value: 'dono/app', branch: 'feat/x' }).expect(201);
      expect((await linksOf(taskId)).links).toHaveLength(1);
      await add(taskId, { kind: 'site', value: 'nada' }).expect(400);
      await add(taskId, { kind: 'event', value: '507f1f77bcf86cd799439011' }).expect(400);
      await http.delete(`/progress/links/${body.id}`).expect(200);
      expect((await linksOf(taskId)).links).toEqual([]);
    });

    it('oferece sem IA o repositório do projeto, o site da descrição e o vínculo da tarefa irmã', async () => {
      const project = await conn.collection('projects').insertOne({
        name: 'App',
        userId: USER,
        githubRepo: 'Dono/App',
      });
      const inProject = { project: String(project.insertedId) };
      const sister = await makeTask({ name: 'Irmã', ...inProject });
      await add(sister, { kind: 'folder', value: 'C:\\App' }).expect(201);
      const taskId = await makeTask({ ...inProject, description: 'Ler https://docs.exemplo.com/a' });
      const { links, suggestions } = await linksOf(taskId);
      expect(links).toEqual([]);
      expect(suggestions.map((s: { value: string }) => s.value)).toEqual([
        'docs.exemplo.com',
        'dono/app',
        'C:\\App',
      ]);
      expect(generateContent).not.toHaveBeenCalled();
    });

    it('a IA só escolhe entre os alvos que existem, e nada é vinculado sozinho', async () => {
      const taskId = await makeTask({ description: 'https://a.com e https://b.com' });
      generateContent.mockResolvedValue(
        '[{"index":1,"reason":"Citado na tarefa"},{"index":9,"reason":"inventado"}]',
      );
      const { body } = await http.post(`/progress/tasks/${taskId}/links/suggest`).expect(201);
      expect(body).toMatchObject({ available: true, suggestions: [{ kind: 'site', value: 'b.com' }] });
      expect((await linksOf(taskId)).links).toEqual([]);
    });

    it('sem nenhum alvo, nem chama a IA', async () => {
      const taskId = await makeTask();
      const { body } = await http.post(`/progress/tasks/${taskId}/links/suggest`).expect(201);
      expect(body).toEqual({ available: false, reason: 'no-candidates' });
      expect(generateContent).not.toHaveBeenCalled();
    });
  });
});
