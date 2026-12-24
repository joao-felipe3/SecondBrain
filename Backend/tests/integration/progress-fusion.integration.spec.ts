/** Integração da Fase 15A, Fatia 6: fusão das fontes, regras automáticas, aprendizado e progresso estimado. */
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
  type AutomaticView,
  type Proposal,
  type SuggestionView,
} from '@src/progress/services/suggestions.service';
import type { AppChangeView } from '@src/shared/app-changes/app-changes.service';
import type { TaskProgressView } from '@src/progress/services/task-progress.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const MIN = 60_000;
const ledger = 'game_ledger';

describe('Progresso automático, Fatia 6 (Fase 15A)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let service: SuggestionsService;
  const generateContent = jest.fn();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('progress-s6');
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
    await enable('github', 'guardian', 'document');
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
  let key = 0;
  type Session = Extract<Proposal, { kind: 'session' }>;
  const session = (taskId: string, from: number, to: number, extra: Partial<Session> = {}): Session => ({
    kind: 'session',
    source: 'guardian',
    evidenceKey: `k${(key += 1)}`,
    taskId,
    confidence: 0.8,
    reason: 'Tempo na pasta',
    startedAt: at(from),
    endedAt: at(to),
    ...extra,
  });
  const commit = (taskId: string, from: number, to: number, seen: number): Session =>
    session(taskId, from, to, {
      source: 'github',
      confidence: 0.5,
      reason: 'Commit. Começo estimado',
      observedFrom: at(seen),
    });
  const answer = (item: SuggestionView, action: string, body: object = {}) =>
    http
      .post(`/progress/suggestions/${item.id}/${action}`)
      .send({ with: item.ids.slice(1), ...body })
      .expect(201);
  const viewOf = async (taskId: string) =>
    (await http.get(`/progress/tasks/${taskId}/links`).expect(200)).body as TaskProgressView;
  const link = (taskId: string, kind = 'folder', value = 'C:\\App') =>
    http.post(`/progress/tasks/${taskId}/links`).send({ kind, value }).expect(201);
  const rule = (taskId: string, source: string, automatic = true) =>
    http.patch(`/progress/tasks/${taskId}/sources/${source}`).send({ automatic });
  const automatic = async () =>
    (await http.get(`/progress/automatic?day=${day()}`).expect(200)).body as AutomaticView[];
  const pending = async () =>
    (await http.get(`/progress/suggestions?day=${day()}`).expect(200)).body as SuggestionView[];
  const sessions = () => conn.collection('pomodoro_sessions').find().sort({ startedAt: 1 }).toArray();
  /** O XP entra por um evento, depois da resposta: espera ele chegar em vez de contar com a pressa da máquina. */
  const expectXp = async (expected: number) => {
    let total = NaN;
    for (let i = 0; i < 50 && total !== expected; i += 1) {
      await new Promise((done) => setTimeout(done, 100));
      const rows = await conn.collection(ledger).find({}).toArray();
      total = rows.reduce((sum, row) => sum + (Number(row.deltas?.xp) || 0), 0);
    }
    expect(total).toBe(expected);
  };

  describe('fontes que viram o mesmo trabalho', () => {
    it('viram uma sugestão só, com mais certeza, e respondem juntas', async () => {
      const taskId = await makeTask();
      await service.propose(USER, commit(taskId, -90, -30, -50));
      await service.propose(USER, session(taskId, -70, -20));
      const [item, ...others] = await pending();
      expect(others).toEqual([]);
      expect(item).toMatchObject({
        sources: ['github', 'guardian'],
        // o começo do commit é estimado: vale o que o Guardião viu
        startedAt: at(-70).toISOString(),
        endedAt: at(-20).toISOString(),
        minutes: 50,
        reason: 'Commit · Tempo na pasta',
      });
      expect(item.confidence).toBeCloseTo(0.9);
      await answer(item, 'accept');
      expect((await sessions()).map((s) => s.actualSeconds)).toEqual([3000]);
      expect(await pending()).toEqual([]);
    });

    it('descartar vale para todas; tarefas diferentes não se juntam', async () => {
      const [a, b] = [await makeTask(), await makeTask({ name: 'Outra' })];
      await service.propose(USER, commit(a, -90, -30, -50));
      await service.propose(USER, session(a, -70, -20));
      await service.propose(USER, session(b, -60, -20));
      const items = await pending();
      expect(items.map((i) => i.ids.length)).toEqual([2, 1]);
      await answer(items[0], 'discard');
      expect((await pending()).map((i) => i.task.id)).toEqual([b]);
    });
  });

  describe('regras automáticas', () => {
    it('sem regra, nada é registrado; com ela, só depois de assentar, e dá para desfazer', async () => {
      const taskId = await makeTask();
      await service.propose(USER, session(taskId, -100, -50));
      expect(await pending()).toHaveLength(1);
      await rule(taskId, 'guardian').expect(200);
      await service.propose(USER, session(taskId, -40, -10));
      // a mais nova ainda pode crescer
      expect(await pending()).toHaveLength(1);
      expect(await getTask(taskId)).toMatchObject({ pomodorosDid: 2 });
      const [done] = await automatic();
      expect(done).toMatchObject({ kind: 'session', minutes: 50, task: { id: taskId } });
      await expectXp(15);

      await http.post(`/progress/suggestions/${done.id}/undo`).expect(201);
      expect(await sessions()).toEqual([]);
      expect((await getTask(taskId)).pomodorosDid).toBe(0);
      await expectXp(0);
      expect(await automatic()).toEqual([]);
      await http.post(`/progress/suggestions/${done.id}/undo`).expect(404);
    });

    it('entra na lista do que o app mudou, e desfazer por um lado vale nos dois', async () => {
      const taskId = await makeTask({ name: 'Relatório' });
      await rule(taskId, 'guardian').expect(200);
      await service.propose(USER, session(taskId, -100, -50));
      expect(await pending()).toEqual([]);
      const changes = async () => (await http.get('/app-changes').expect(200)).body as AppChangeView[];
      const [change] = await changes();
      expect(change).toMatchObject({ source: 'auto-progress', title: '50 min em “Relatório”' });
      expect(change.reason).toContain('Regra automática ligada por você.');

      await http.post(`/app-changes/${change.id}/undo`).expect(200);
      expect(await sessions()).toEqual([]);
      expect(await automatic()).toEqual([]);

      await service.propose(USER, session(taskId, -240, -200));
      await pending();
      const [done] = await automatic();
      await http.post(`/progress/suggestions/${done.id}/undo`).expect(201);
      expect((await changes()).map(({ undone }) => undone)).toEqual([true, true]);
    });

    it('trabalho visto por outra fonte sem regra espera a pessoa, e concluir sempre pergunta', async () => {
      const taskId = await makeTask({
        checklist: [{ item: 'Escrever testes', completed: false, order: 0 }],
      });
      const base = { source: 'github' as const, taskId, confidence: 0.9, reason: 'PR' };
      await rule(taskId, 'guardian').expect(200);
      await service.propose(USER, commit(taskId, -120, -60, -80));
      await service.propose(USER, session(taskId, -100, -50));
      expect(await pending()).toHaveLength(1);

      await rule(taskId, 'github').expect(200);
      await service.propose(USER, {
        ...base,
        kind: 'step',
        step: 'Escrever testes',
        occurredAt: at(-5),
        evidenceKey: 'passo',
      });
      await service.propose(USER, { ...base, kind: 'task', occurredAt: at(-5), evidenceKey: 'pr' });
      expect((await pending()).map((i) => i.kind)).toEqual(['task']);
      const step = (await automatic()).find((i) => i.kind === 'step')!;
      expect((await getTask(taskId)).checklist[0].completed).toBe(true);
      await http.post(`/progress/suggestions/${step.id}/undo`).expect(201);
      expect((await getTask(taskId)).checklist[0].completed).toBe(false);
    });

    it('desligar a regra volta a perguntar; fonte que não existe é recusada', async () => {
      const taskId = await makeTask();
      await rule(taskId, 'guardian').expect(200);
      await rule(taskId, 'guardian', false).expect(200);
      await rule(taskId, 'outra').expect(400);
      await service.propose(USER, session(taskId, -100, -50));
      expect(await pending()).toHaveLength(1);
    });

    it('o que a própria pessoa aceitou não se desfaz por aqui', async () => {
      const taskId = await makeTask();
      await service.propose(USER, session(taskId, -100, -50));
      const [item] = await pending();
      await answer(item, 'accept');
      await http.post(`/progress/suggestions/${item.id}/undo`).expect(404);
    });
  });

  describe('aprender com as respostas', () => {
    it('três recusas seguidas calam a fonte só nesta tarefa, e dá para voltar atrás', async () => {
      const [taskId, other] = [await makeTask(), await makeTask({ name: 'Outra' })];
      await link(taskId);
      const discardOne = async (from: number) => {
        await service.propose(USER, session(taskId, from, from + 10));
        const [item] = await pending();
        await answer(item, 'discard');
        return item.confidence;
      };
      const trust = [await discardOne(-200), await discardOne(-180), await discardOne(-160)];
      expect(trust[0]).toBeCloseTo(0.8);
      expect(trust[2]).toBeLessThan(trust[1]);
      expect(await service.propose(USER, session(taskId, -100, -50))).toBe(false);
      expect(await service.propose(USER, commit(taskId, -100, -50, -60))).toBe(true);
      expect(await service.propose(USER, session(other, -40, -10))).toBe(true);
      expect((await viewOf(taskId)).sources).toEqual([
        { source: 'guardian', name: 'Guardião do computador', automatic: false, muted: true },
      ]);

      await http.post(`/progress/tasks/${taskId}/sources/guardian/resume`).expect(201);
      expect((await viewOf(taskId)).sources[0].muted).toBe(false);
      expect(await service.propose(USER, session(taskId, -100, -50))).toBe(true);
    });

    it('o ajuste de sempre no começo estimado passa a valer sozinho, sem se apagar', async () => {
      const taskId = await makeTask();
      const step = async (from: number, edit: object) => {
        await service.propose(USER, commit(taskId, from, from + 60, from + 50));
        const [item] = await pending();
        await answer(item, 'accept', edit);
        return Math.round((Date.parse(item.startedAt!) - at(from).getTime()) / MIN);
      };
      for (const from of [-900, -800, -700]) {
        expect(await step(from, { startedAt: at(from + 20) })).toBe(0);
      }
      expect(await step(-600, {})).toBe(20);
      expect(await step(-500, {})).toBe(20);
      expect(await step(-400, {})).toBe(20);
    });
  });

  it('o progresso estimado fica separado do confirmado', async () => {
    const taskId = await makeTask();
    await link(taskId);
    await service.propose(USER, session(taskId, -200, -150));
    await answer((await pending())[0], 'accept');
    await service.propose(USER, session(taskId, -100, -75));
    expect((await viewOf(taskId)).progress).toEqual({
      plannedMinutes: 100,
      confirmedMinutes: 50,
      waitingMinutes: 25,
      waitingSteps: 0,
    });
  });
});
