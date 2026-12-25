/** Integração da tela Evolução (Fase 17, item 3): o tempo por semana sai do banco e das rotas certas. */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
import * as request from 'supertest';
import { EvolutionFocusService } from '@src/evolution/services/evolution-focus.service';
import { EvolutionMonthService } from '@src/evolution/services/evolution-month.service';
import { EvolutionTasksService } from '@src/evolution/services/evolution-tasks.service';
import { EvolutionTimeService } from '@src/evolution/services/evolution-time.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;
/** Quarta-feira: a última semana inteira é de 14 a 20 de dezembro. */
const NOW = new Date('2026-12-23T15:00:00.000Z');

describe('Evolução (Fase 17)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let time: EvolutionTimeService;
  let focus: EvolutionFocusService;
  let tasks: EvolutionTasksService;
  let month: EvolutionMonthService;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('evolution');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    time = app.get(EvolutionTimeService);
    focus = app.get(EvolutionFocusService);
    tasks = app.get(EvolutionTasksService);
    month = app.get(EvolutionMonthService);
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of [
      'pomodoro_sessions',
      'tasks',
      'projects',
      'context_signals',
      'ema_checkins',
      'debriefs',
      'start_helps',
    ]) {
      await conn.collection(name).deleteMany({});
    }
  });

  const work = (startedAt: string | Date, minutes: number, extra: object = {}) =>
    conn.collection('pomodoro_sessions').insertOne({
      userId: USER,
      taskId: null,
      kind: 'focus',
      plannedSeconds: minutes * 60,
      actualSeconds: minutes * 60,
      completed: true,
      startedAt: new Date(startedAt),
      endedAt: new Date(new Date(startedAt).getTime() + minutes * 60_000),
      ...extra,
    });
  const task = async (extra: object) => {
    const _id = new Types.ObjectId();
    await conn.collection('tasks').insertOne({ _id, userId: USER, name: 'Tarefa', ...extra });
    return String(_id);
  };

  it('sem registros, ou só com a semana em curso, não inventa número', async () => {
    const empty = { weeks: [], usual: null, before: null, byProject: [], byType: [] };
    expect(await time.view(USER, 12, NOW)).toMatchObject(empty);
    await work('2026-12-22T12:00:00.000Z', 60);
    expect(await time.view(USER, 12, NOW)).toMatchObject({ ...empty, until: '2026-12-20' });
  });

  it('separa missão de rotina e soma por projeto e por tipo, só com semanas inteiras', async () => {
    const project = new Types.ObjectId();
    await conn
      .collection('projects')
      .insertOne({ _id: project, name: 'Monografia', userId: USER, workType: 'writing' });
    const chapter = await task({
      project,
      isConcluded: true,
      status: 'done',
      statusUpdatedAt: new Date('2026-12-15T18:00:00.000Z'),
    });
    const dishes = await task({ kind: 'upkeep' });
    await work('2026-12-03T12:00:00.000Z', 500); // semana de começo, cortada: fica de fora
    await work('2026-12-08T12:00:00.000Z', 30, { taskId: chapter });
    await work('2026-12-14T12:00:00.000Z', 90, { taskId: chapter });
    await work('2026-12-14T15:00:00.000Z', 20, { taskId: dishes });
    await work('2026-12-20T12:00:00.000Z', 40, { kind: 'tracked', taskId: 'apagada' });
    await work('2026-12-20T16:00:00.000Z', 10, { kind: 'short-break' });
    await work('2026-12-20T17:00:00.000Z', 99, { userId: 'outra-pessoa' });
    await work('2026-12-21T12:00:00.000Z', 99); // semana em curso
    expect(await time.view(USER, 12, NOW)).toEqual({
      period: 12,
      until: '2026-12-20',
      weeks: [
        { from: '2026-12-07', to: '2026-12-13', quest: 30, upkeep: 0 },
        { from: '2026-12-14', to: '2026-12-20', quest: 130, upkeep: 20 },
      ],
      usual: null,
      now: { minutes: 180, tasks: 1, activeDays: 1.5 },
      before: null,
      byProject: [
        { id: String(project), name: 'Monografia', minutes: 120 },
        { id: null, name: null, minutes: 60 },
      ],
      byType: [
        { type: 'writing', minutes: 120 },
        { type: null, minutes: 40 },
        { type: 'maintenance', minutes: 20 },
      ],
    });
  });

  it('só compara com o período anterior quando o histórico cobre os dois', async () => {
    // uma hora por semana, sempre na quarta: 8 semanas inteiras, e o dobro nas 4 últimas
    for (let ago = 1; ago <= 8; ago += 1) {
      await work(new Date(NOW.getTime() - ago * 7 * DAY), ago <= 4 ? 120 : 60);
    }
    // a primeira é numa quarta: aquela semana não entra
    expect((await time.view(USER, 4, NOW)).before).toBeNull();
    await work(new Date(NOW.getTime() - 9 * 7 * DAY), 60);
    const view = await time.view(USER, 4, NOW);
    expect(view.weeks).toHaveLength(4);
    expect(view).toMatchObject({
      usual: 90,
      now: { minutes: 480, activeDays: 1 },
      before: { minutes: 240, activeDays: 1 },
    });
    expect((await time.view(USER, 12, NOW)).weeks).toHaveLength(8);
  });

  it('o foco usa só o que o relógio mediu e o que o Guardião viu desta pessoa', async () => {
    const signal = (occurredAt: string, extra: object = {}) =>
      conn.collection('context_signals').insertOne({
        userId: USER,
        source: 'os-guardian',
        dopamineCategory: 'short-video',
        durationSeconds: 1200,
        occurredAt: new Date(occurredAt),
        dayKey: occurredAt.slice(0, 10),
        ...extra,
      });
    await work('2026-11-30T12:00:00.000Z', 25, { switchReason: 'blocked', completed: false });
    await work('2026-12-14T12:00:00.000Z', 25);
    await work('2026-12-15T12:00:00.000Z', 45, { kind: 'tracked' });
    await work('2026-12-16T12:00:00.000Z', 25, { userId: 'outra-pessoa' });
    await signal('2026-12-10T20:00:00.000Z'); // semana cortada: fica de fora da média
    await signal('2026-12-15T20:00:00.000Z', { dopamineCategory: 'social', durationSeconds: 600 });
    await signal('2026-12-15T20:00:00.000Z', { source: 'app' });
    await signal('2026-12-22T20:00:00.000Z'); // semana em curso
    await conn.collection('ema_checkins').insertMany([
      { userId: USER, dayKey: '2026-12-14', answers: { energy: 5 }, occurredAt: NOW },
      { userId: USER, dayKey: '2026-12-15', answers: { mood: 2 }, occurredAt: NOW },
    ]);
    const view = await focus.view(USER, 12, NOW);
    expect(view.troubles).toEqual([{ reason: 'blocked', count: 1 }]);
    expect(view.screens).toEqual({
      weeks: 1,
      categories: [{ id: 'social', minutes: 10 }],
    });
    expect(view.hours.focus.weeks).toBe(3);
    expect(view.hours.screens.slots.flat().reduce((a, b) => a + b, 0)).toBe(10);
    expect(view.lengths[1]).toEqual({ upTo: 35, sessions: 2, finished: 1 });
    expect(view.energy).toMatchObject({
      days: 1,
      levels: [{ level: 'high', days: 1, minutes: 25 }, {}, {}],
    });
    expect(view.needs.minInterruptions).toBe(8);
  });

  it('compara o previsto com o tempo da tarefa inteira, e lê só as respostas desta pessoa', async () => {
    const done = (at: string, extra: object = {}) =>
      task({
        isConcluded: true,
        status: 'done',
        statusUpdatedAt: new Date(at),
        pomodorosPlanned: 2,
        ...extra,
      });
    const essay = await done('2026-12-15T18:00:00.000Z');
    await work('2026-11-23T12:00:00.000Z', 30, { taskId: essay }); // antes da semana em que terminou
    await work('2026-12-15T12:00:00.000Z', 45, { taskId: essay });
    const quick = await done('2026-12-16T18:00:00.000Z', { pertExpectedMinutes: 100 });
    await work('2026-12-16T12:00:00.000Z', 90, { taskId: quick });
    await done('2026-12-16T18:00:00.000Z'); // sem tempo registrado
    const dishes = await done('2026-12-16T18:00:00.000Z', { kind: 'upkeep' });
    await work('2026-12-16T13:00:00.000Z', 99, { taskId: dishes });
    const odd = await done('2026-12-17T18:00:00.000Z');
    await work('2026-12-17T12:00:00.000Z', 300, { taskId: odd });
    const running = await done('2026-12-22T18:00:00.000Z'); // semana em curso
    await work('2026-12-22T12:00:00.000Z', 300, { taskId: running });
    const talk = (day: string, extra: object) =>
      conn
        .collection('debriefs')
        .insertOne({ userId: USER, taskId: day, day, skipped: false, ...extra });
    await talk('2026-12-17', { taskId: odd, bottleneck: 'fatigue', estimate: 'one-off', fix: 'split' });
    await talk('2026-12-16', { bottleneck: 'too-big', worked: 'split' });
    await talk('2026-12-15', { bottleneck: 'too-big', worked: null });
    await talk('2026-12-14', { bottleneck: null, skipped: true });
    await talk('2026-12-22', { bottleneck: 'unclear' }); // semana em curso
    await talk('2026-12-18', { userId: 'outra-pessoa', bottleneck: 'unclear' });

    const help = (chosenAt: string, extra: object = {}) =>
      conn.collection('start_helps').insertOne({
        userId: USER,
        taskId: essay,
        way: 'tiny-step',
        helped: true,
        postponeCount: 2,
        chosenAt: new Date(chosenAt),
        ...extra,
      });
    await help('2026-12-15T12:00:00.000Z');
    await help('2026-12-16T12:00:00.000Z');
    await help('2026-12-17T12:00:00.000Z', { helped: false });
    await help('2026-12-17T12:00:00.000Z', { userId: 'outra-pessoa' });
    await help('2026-12-22T12:00:00.000Z'); // semana em curso

    const totals = { tasks: 2, close: 1, planned: 150, actual: 165 };
    const view = await tasks.view(USER, 12, NOW);
    expect(view.estimates.weeks).toHaveLength(4);
    expect(view.estimates.weeks[3]).toEqual({ from: '2026-12-14', to: '2026-12-20', ...totals });
    expect(view.estimates).toMatchObject({ now: totals, before: null });
    expect(view.stuck).toEqual([
      { id: 'too-big', count: 2 },
      { id: 'fatigue', count: 1 },
    ]);
    expect(view.helped).toEqual([
      { id: 'tiny-step', count: 2 },
      { id: 'split', count: 1 },
    ]);
  });

  it('a previsão só tem período anterior quando o histórico cobre os dois', async () => {
    await work('2026-10-26T12:00:00.000Z', 5);
    const old = await task({
      isConcluded: true,
      status: 'done',
      statusUpdatedAt: new Date('2026-11-10T12:00:00.000Z'),
      pomodorosPlanned: 1,
    });
    await work('2026-11-10T10:00:00.000Z', 50, { taskId: old });
    const { estimates } = await tasks.view(USER, 4, NOW);
    expect(estimates.weeks).toHaveLength(4);
    expect(estimates.now.tasks).toBe(0);
    expect(estimates.before).toEqual({ tasks: 1, close: 0, planned: 25, actual: 50 });
  });

  describe('resumo do mês', () => {
    const done = (at: string, extra: object = {}) =>
      task({ isConcluded: true, status: 'done', statusUpdatedAt: new Date(at), ...extra });

    it('sem registro, abre vazio e sem comparação', async () => {
      expect(await month.view(USER, undefined, NOW)).toEqual({
        month: '2026-12',
        from: '2026-12-01',
        to: '2026-12-23',
        running: true,
        firstMonth: null,
        thisMonth: '2026-12',
        now: { minutes: 0, tasks: 0, routine: 0 },
        before: null,
        projects: [],
        areas: [],
      });
    });

    it('junta horas e conclusões por projeto e compara com o mesmo trecho do mês anterior', async () => {
      const thesis = new Types.ObjectId();
      await conn.collection('projects').insertOne({ _id: thesis, name: 'Monografia', userId: USER });
      await done('2026-10-05T12:00:00.000Z');
      const chapter = await done('2026-12-10T18:00:00.000Z', { name: 'Capítulo 2', project: thesis });
      await done('2026-12-02T18:00:00.000Z', { name: 'Capítulo 1', project: thesis });
      await done('2026-12-03T18:00:00.000Z', { name: 'Comprar pão', project: new Types.ObjectId() });
      await done('2026-12-03T19:00:00.000Z', { name: 'Louça', kind: 'upkeep' });
      await done('2026-11-10T18:00:00.000Z', { name: 'Esboço', project: thesis });
      await done('2026-11-28T18:00:00.000Z', { name: 'Depois do dia 23' });
      await work('2026-12-09T12:00:00.000Z', 90, { taskId: chapter });
      await work('2026-12-09T15:00:00.000Z', 30);
      await work('2026-12-09T16:00:00.000Z', 50, { userId: 'outra-pessoa' });
      await work('2026-12-09T17:00:00.000Z', 10, { kind: 'short-break' });
      await work('2026-11-09T12:00:00.000Z', 45, { taskId: chapter });
      await work('2026-11-29T12:00:00.000Z', 500, { taskId: chapter });

      expect(await month.view(USER, '2026-12', NOW)).toMatchObject({
        running: true,
        firstMonth: '2026-10',
        now: { minutes: 120, tasks: 3, routine: 1 },
        before: { month: '2026-11', from: '2026-11-01', to: '2026-11-23', minutes: 45, tasks: 1 },
        projects: [
          {
            id: String(thesis),
            name: 'Monografia',
            minutes: 90,
            minutesBefore: 45,
            done: ['Capítulo 1', 'Capítulo 2'],
          },
          { id: null, name: null, minutes: 30, minutesBefore: 0, done: ['Comprar pão'] },
        ],
      });
    });

    it('um mês fechado se compara com o anterior inteiro; o primeiro não tem com que comparar', async () => {
      await work('2026-10-01T12:00:00.000Z', 10);
      await work('2026-10-31T12:00:00.000Z', 20);
      await work('2026-11-30T12:00:00.000Z', 60);
      const november = await month.view(USER, '2026-11', NOW);
      expect(november).toMatchObject({ running: false, to: '2026-11-30', now: { minutes: 60 } });
      expect(november.before).toMatchObject({ to: '2026-10-31', minutes: 30 });
      expect((await month.view(USER, '2026-10', NOW)).before).toBeNull();
    });
  });

  it('as rotas respondem e recusam um período que não existe', async () => {
    const http = request(app.getHttpServer());
    const ok = await http.get('/evolution/time').expect(200);
    expect(ok.body).toMatchObject({ period: 12, weeks: [] });
    expect((await http.get('/evolution/time?weeks=52').expect(200)).body).toMatchObject({ period: 52 });
    await http.get('/evolution/time?weeks=7').expect(400);
    expect((await http.get('/evolution/focus?weeks=4').expect(200)).body).toMatchObject({
      period: 4,
      troubles: [],
      screens: { weeks: 0, categories: [] },
    });
    expect((await http.get('/evolution/tasks').expect(200)).body).toMatchObject({
      period: 12,
      estimates: { weeks: [], before: null },
      stuck: [],
      helped: [],
    });
    expect((await http.get('/evolution/month?month=2026-10').expect(200)).body).toMatchObject({
      month: '2026-10',
      projects: [],
    });
    await http.get('/evolution/month?month=2026-13').expect(400);
    expect((await http.get('/evolution/projects').expect(200)).body).toEqual({
      projects: [],
      unmeasured: [],
    });
  });
});
