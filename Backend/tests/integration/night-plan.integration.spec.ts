/** Integração da Fase 16: o plano da noite sugere até 3 focos e só muda o dia se a pessoa aceitar (ADR-036). */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { DayPlanExplainAiService } from '@src/ai/services/tasks/day-plan-explain-ai.service';
import { addDays, localDayKey } from '@src/gamification/rules/game-days.util';
import type { NightPlan } from '@src/projects/schemas/night-plan.schema';
import { pickFocuses } from '@src/projects/services/planning/night-plan.util';
import {
  NightPlanService,
  type NightPlanView,
} from '@src/projects/services/planning/night-plan.service';
import type { AppChangeView } from '@src/shared/app-changes/app-changes.service';
import { JobQueue } from '@src/shared/jobs/job-queue.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';

describe('O plano da noite (Fase 16)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let night: NightPlanService;
  let queue: JobQueue;
  let gemini: jest.SpyInstance;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('nightplan');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(conn.models).map((model) => model.init()));
    http = request(app.getHttpServer());
    night = app.get(NightPlanService, { strict: false });
    queue = app.get(JobQueue, { strict: false });
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of [
      'tasks',
      'settings',
      'routine_blocks',
      'day_layouts',
      'night_plans',
      'background_jobs',
      'app_changes',
      'character_states',
      'commitments',
    ]) {
      await conn.collection(name).deleteMany({});
    }
    gemini = jest
      .spyOn(app.get(GeminiExecutorService, { strict: false }), 'generateContent')
      .mockRejectedValue(new Error('sem IA'));
  });
  afterEach(() => jest.restoreAllMocks());

  // o mesmo fuso que o servidor usa para quem nunca abriu o app
  const TODAY = localDayKey(new Date(), 0);

  const task = async (name: string, priority: number, body: object = {}) => {
    const { body: saved } = await http
      .post('/tasks')
      .send({ name, priority, pomodorosPlanned: 2, deadline: `${TODAY}T15:00:00.000Z`, ...body })
      .expect(201);
    return (saved as { _id: string })._id;
  };
  /** Quatro tarefas que vencem hoje, da mais para a menos importante. */
  const fourTasks = async () => [
    await task('Relatório', 4),
    await task('Leitura', 3),
    await task('Planilha', 2),
    await task('Revisão', 1),
  ];
  const view = async (nowMinute = 0) =>
    (await http.get('/day-plan/night').query({ date: TODAY, nowMinute }).expect(200))
      .body as NightPlanView;
  const ids = (plan: NightPlanView) => plan.focuses.map(({ id }) => id);
  const answer = (choice: string, focusIds: string[], body: object = {}, status = 201) =>
    http
      .post('/day-plan/night')
      .send({ date: TODAY, nowMinute: 0, choice, focusIds, ...body })
      .expect(status)
      .then((res) => res.body as NightPlanView);
  const layout = async () => (await http.get('/day-layout').query({ date: TODAY })).body;
  const changes = async () => (await http.get('/app-changes').expect(200)).body as AppChangeView[];
  const stored = async () =>
    (await conn.collection('night_plans').findOne({ userId: USER })) as unknown as NightPlan;

  it('a fila monta o plano de hoje, deixa o de amanhã marcado e não repete o trabalho', async () => {
    await fourTasks();
    await night.schedule();
    await night.schedule();
    const jobs = await conn.collection('background_jobs').find({ kind: 'night-plan' }).toArray();
    expect(jobs.map(({ key }) => key).sort()).toEqual([
      `${USER}:${TODAY}`,
      `${USER}:${addDays(TODAY, 1)}`,
    ]);
    expect((jobs[0].runAt as Date).toISOString()).toBe(`${TODAY}T04:00:00.000Z`);

    // o servidor voltou no meio do dia: a hora já passou
    await conn
      .collection('background_jobs')
      .updateOne({ key: `${USER}:${TODAY}` }, { $set: { runAt: new Date(0) } });
    expect(await queue.runDue()).toBe(1);
    const first = await stored();
    expect(first).toMatchObject({ day: TODAY, version: 1, status: 'open' });
    await night.build(USER, TODAY);
    expect(await conn.collection('night_plans').countDocuments()).toBe(1);
  });

  it('sugere 3 focos com motivo, tempo e janela, sem mexer no dia', async () => {
    const [a, b, c] = await fourTasks();
    await night.build(USER, TODAY);
    const plan = await view();
    expect(plan).toMatchObject({ status: 'open', swapped: false });
    expect(ids(plan)).toEqual([a, b, c]);
    expect(plan.focuses[0]).toMatchObject({
      name: 'Relatório',
      minutes: 60,
      window: 0,
      start: 420,
      end: 1380,
      why: 'Vence hoje · Prioridade urgente',
      canSwap: true,
    });
    expect(plan.focuses[0].cost).toBeGreaterThan(0);
    expect((await layout()).savedAt).toBeNull();
    expect(await changes()).toEqual([]);
  });

  it('a IA só escreve o motivo, recebe só nome e razões, e o pedido fica guardado', async () => {
    const [a, b, , d] = await fourTasks();
    // a explicação guarda respostas em memória entre os testes
    const ai = app.get(DayPlanExplainAiService, { strict: false });
    const explain = jest.spyOn(ai, 'explain').mockResolvedValue({
      available: true,
      summary: '',
      items: [{ id: a, why: 'É o que mais pesa hoje.' }],
      cached: false,
    });
    await night.build(USER, TODAY);
    const { tasks } = explain.mock.calls[0][0];
    expect(tasks.map(({ id }) => id)).toContain(d);
    expect(Object.keys(tasks[0]).sort()).toEqual(['id', 'name', 'reasons']);
    const { focuses } = await view();
    expect(focuses[0].why).toBe('É o que mais pesa hoje.');
    expect(focuses[1]).toMatchObject({ id: b, why: 'Vence hoje · Prioridade alta' });
    expect((await stored()).wording).toMatchObject({
      prompt: 'tasks.day-plan-explain',
      sent: tasks,
      failure: '',
    });
  });

  it('fica fora do compromisso, também do que foi marcado depois de o plano ficar pronto', async () => {
    const [a] = await fourTasks();
    const commit = (startMinute: number, durationMinutes: number) =>
      http
        .post('/commitments')
        .send({ name: 'Dentista', date: TODAY, startMinute, durationMinutes })
        .expect(201);
    await commit(420, 180);
    await night.build(USER, TODAY);
    expect((await view()).focuses[0]).toMatchObject({ id: a, start: 600, end: 1380 });
    await commit(600, 120);
    expect((await view()).focuses[0]).toMatchObject({ id: a, start: 720, end: 1380 });
  });

  it('com a IA do plano desligada, nada sai para o Gemini', async () => {
    await fourTasks();
    await conn
      .collection('settings')
      .updateOne({ userId: USER }, { $set: { dayPlanAiEnabled: false } }, { upsert: true });
    await night.build(USER, TODAY);
    expect(gemini).not.toHaveBeenCalled();
    expect((await stored()).wording).toBeNull();
    expect((await view()).focuses).toHaveLength(3);
  });

  it('aceitar põe os focos nas janelas, fica na lista do que o app mudou e dá para desfazer', async () => {
    const [a, b, c] = await fourTasks();
    await night.build(USER, TODAY);
    await answer('accept', [a, b], {}, 409);
    const accepted = await answer('accept', [a, b, c]);
    expect(accepted.status).toBe('accepted');
    expect(ids(accepted)).toEqual([a, b, c]);
    expect((await layout()).placements).toEqual([a, b, c].map((taskId) => ({ taskId, window: 0 })));
    await answer('accept', [a, b, c], {}, 409);

    const [change, ...others] = await changes();
    expect(others).toEqual([]);
    expect(change).toMatchObject({ source: 'night-plan', canUndo: true });
    expect(change.title).toContain('“Relatório”, “Leitura”, “Planilha”');
    // o que foi guardado basta para refazer a mesma conta
    const { accepted: kept } = await stored();
    expect(pickFocuses(kept!.input, kept!.morning)).toEqual(kept!.focuses);

    await http.post(`/app-changes/${change.id}/undo`).expect(200);
    expect((await layout()).placements).toEqual([]);
    expect((await view()).status).toBe('open');
  });

  it('aceito no meio do dia, o plano começa agora', async () => {
    const [a, b, c] = await fourTasks();
    await night.build(USER, TODAY);
    await answer('accept', [a, b, c], { nowMinute: 603 });
    expect((await layout()).resumeAt).toBe(605);
  });

  it('não desfaz por cima do que a pessoa mudou no dia', async () => {
    const [a, b, c] = await fourTasks();
    await night.build(USER, TODAY);
    await answer('accept', [a, b, c]);
    const mine = { day: TODAY, placements: [{ taskId: b, window: 0 }], resumeAt: null };
    await http.post('/day-layout').send(mine).expect(200);
    await answer('undo', [], {}, 409);
    expect((await layout()).placements).toEqual(mine.placements);
  });

  it('trocar chama a próxima, ignorar esconde, e os dois voltam atrás', async () => {
    const [a, b, c, d] = await fourTasks();
    await night.build(USER, TODAY);
    const swapped = await answer('swap', [a, b, c], { taskId: b });
    expect(ids(swapped)).toEqual([a, c, d]);
    expect(swapped).toMatchObject({ swapped: true });
    expect(swapped.focuses.every(({ canSwap }) => !canSwap)).toBe(true);
    // a troca entra no registro do que foi aceito
    await answer('accept', [a, c, d]);
    expect((await changes())[0].reason).toContain('Você tirou “Leitura”');
    await answer('undo', []);
    expect(ids(await answer('undo', []))).toEqual([a, b, c]);

    expect((await answer('ignore', [a, b, c])).status).toBe('ignored');
    expect((await view()).focuses).toEqual([]);
    expect((await answer('undo', [])).status).toBe('open');
  });

  it('tarefa concluída sai da sugestão, e quem já montou o dia não a vê', async () => {
    const [a, b, c, d] = await fourTasks();
    await night.build(USER, TODAY);
    await conn.collection('tasks').updateOne({ name: 'Relatório' }, { $set: { isConcluded: true } });
    expect(ids(await view())).toEqual([b, c, d]);
    await answer('accept', [a, b, c], {}, 409);
    await http
      .post('/day-layout')
      .send({ day: TODAY, placements: [{ taskId: d, window: 0 }], resumeAt: null })
      .expect(200);
    expect(await view()).toEqual({ status: 'none', focuses: [], swapped: false });
  });

  it('o que ficou de ontem volta, e desligar a sugestão para tudo', async () => {
    const id = await task('Sobrou', 1, { deadline: `${addDays(TODAY, 30)}T15:00:00.000Z` });
    await http
      .post('/day-layout')
      .send({ day: addDays(TODAY, -1), placements: [{ taskId: id, window: 0 }], resumeAt: null })
      .expect(200);
    await night.build(USER, TODAY);
    expect((await view()).focuses[0].why).toContain('Ficou de ontem');

    await conn
      .collection('settings')
      .updateOne({ userId: USER }, { $set: { mutedSuggestions: ['night-plan'] } }, { upsert: true });
    expect((await view()).status).toBe('none');
    await conn.collection('night_plans').deleteMany({});
    await night.build(USER, TODAY);
    expect(await stored()).toBeNull();
  });
});
