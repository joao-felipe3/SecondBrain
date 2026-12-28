/** Integração da Fase 15B: plano de algumas semanas (itens 23 e 28, ADR-031). */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { addDays } from '@src/gamification/rules/game-days.util';
import type { CyclePlanOptions, CyclePlanView } from '@src/mirror/services/cycle-plan.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;
/** Longe o bastante para o prazo não pesar na ordem do Plano do dia, em qualquer data. */
const DEADLINE = new Date(Date.now() + 90 * DAY).toISOString();

describe('Plano de algumas semanas (Fase 15B)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('cycleplan');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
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
      'projects',
      'tasks',
      'pomodoro_sessions',
      'cycle_plans',
      'light_weeks',
      'settings',
    ]) {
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
  const work = (taskId: string | null, minutes: number, daysAgo = 0, quality: number | null = null) => {
    const startedAt = new Date(Date.now() - daysAgo * DAY - (clock += 1000));
    return conn.collection('pomodoro_sessions').insertOne({
      userId: USER,
      taskId,
      kind: 'focus',
      plannedSeconds: minutes * 60,
      actualSeconds: minutes * 60,
      completed: true,
      quality,
      startedAt,
      endedAt: startedAt,
    });
  };
  const plan = async () =>
    (await http.get('/mirror/plan').expect(200)).body.plan as CyclePlanView | null;
  const save = (body: object, status = 201) => http.post('/mirror/plan').send(body).expect(status);
  const shift = async (days: number) => {
    const { from } = (await conn.collection('cycle_plans').findOne({ userId: USER }))!;
    await conn
      .collection('cycle_plans')
      .updateOne({ userId: USER }, { $set: { from: addDays(from as string, days) } });
  };

  it('sem plano devolve nulo; as opções trazem só projetos abertos, com o costume de cada um', async () => {
    expect(await plan()).toBeNull();
    const tcc = await project({ workType: 'writing' });
    await project({ name: 'Antigo', status: 'archived' });
    const daily = await project({ name: 'Cotidiano' });
    await conn.collection('projects').updateOne({ name: 'Cotidiano' }, { $set: { kind: 'routine' } });
    await save({ weeks: 4, mainId: daily._id, mainGoal: 60 }, 400);
    const reading = await task({ project: tcc._id });
    await work(reading._id, 300, 13);
    await work(reading._id, 300, 1);
    const { body } = await http.get('/mirror/plan/options').expect(200);
    const options = body as CyclePlanOptions;
    expect(options.projects).toEqual([
      { id: tcc._id, name: 'TCC', workType: 'writing', usual: 300, planned: null },
    ]);
    expect(options).toMatchObject({ habits: [], basisDays: 28, recordedDays: 14 });
  });

  it('soma a semana por projeto, sem misturar o resto, e para sem apagar o que foi feito', async () => {
    const [tcc, english] = [await project(), await project({ name: 'Inglês' })];
    const [reading, verbs, loose] = [
      await task({ project: tcc._id }),
      await task({ project: english._id }),
      await task({ name: 'Arrumar' }),
    ];
    await save({
      weeks: 6,
      mainId: tcc._id,
      mainGoal: 300,
      supportId: english._id,
      supportGoal: 60,
    });
    await work(reading._id, 50, 0, 4);
    await work(verbs._id, 30);
    await work(loose._id, 20);
    await work(null, 10);
    await http.patch(`/tasks/${reading._id}/conclude`).expect(200);
    expect(await plan()).toMatchObject({
      weeks: 6,
      week: 1,
      over: false,
      main: { name: 'TCC', goal: 300, weekGoal: 300, minutes: 50 },
      support: { name: 'Inglês', goal: 60, minutes: 30 },
      habit: null,
      others: 30,
      current: { activeDays: 1, minutes: 80, tasks: 1, quality: { average: 4, count: 1 } },
    });
    // a semana leve diminui a meta junto
    const { from } = (await plan())!;
    const light = { userId: USER, status: 'accepted', from, to: addDays(from, 6) };
    await conn.collection('light_weeks').insertOne(light);
    expect((await plan())!.main).toMatchObject({ goal: 300, weekGoal: 210 });

    await http.delete('/mirror/plan').expect(200);
    expect(await plan()).toBeNull();
    expect(await conn.collection('pomodoro_sessions').countDocuments()).toBe(4);
  });

  it('mudar mantém as semanas; trocar o principal, ou guardar depois do fim, começa de novo', async () => {
    const [tcc, english] = [await project(), await project({ name: 'Inglês' })];
    const body = { weeks: 4, mainId: tcc._id, mainGoal: 300 };
    await Promise.all([save(body), save(body)]);
    expect(await conn.collection('cycle_plans').countDocuments()).toBe(1);
    const start = (await plan())!.from;
    await shift(-8);
    await save({ ...body, mainGoal: 240, weeks: 6 });
    expect(await plan()).toMatchObject({ week: 2, weeks: 6, from: addDays(start, -8) });
    expect((await plan())!.history).toHaveLength(2);
    await save({ ...body, mainId: english._id });
    expect(await plan()).toMatchObject({ week: 1, from: start });
    await shift(-28);
    expect(await plan()).toMatchObject({ over: true, week: 4 });
    await save({ ...body, mainId: english._id });
    expect(await plan()).toMatchObject({ over: false, week: 1, from: start });
    // o plano é de cada pessoa
    await conn.collection('cycle_plans').updateMany({}, { $set: { userId: 'outra-pessoa' } });
    expect(await plan()).toBeNull();
    await http.delete('/mirror/plan').expect(200);
    expect(await conn.collection('cycle_plans').countDocuments()).toBe(1);
  });

  it('recusa projeto fechado, apoio igual ou maior que o principal e dados estranhos', async () => {
    const [tcc, english] = [await project(), await project({ name: 'Inglês' })];
    const closed = await project({ name: 'Antigo', status: 'archived' });
    const body = { weeks: 4, mainId: tcc._id, mainGoal: 300 };
    for (const bad of [
      { ...body, mainId: closed._id },
      { ...body, mainId: '6b2b29415cd53e45b2c6e52d' },
      { ...body, mainId: { $ne: null } },
      { ...body, weeks: 5 },
      { ...body, mainGoal: 10 },
      { ...body, supportId: tcc._id, supportGoal: 60 },
      { ...body, supportId: english._id },
      { ...body, supportId: english._id, supportGoal: 300 },
      { ...body, habitId: '6b2b29415cd53e45b2c6e52d' },
    ]) {
      await save(bad, 400);
    }
    expect(await plan()).toBeNull();
    // um projeto apagado no meio não derruba a tela
    await save(body);
    await conn.collection('projects').deleteMany({});
    expect((await plan())!.main.name).toBeNull();
  });

  it('conta o hábito de manutenção pelo dia em que foi feito', async () => {
    const tcc = await project();
    const meditate = await task({
      name: 'Meditar',
      deadline: new Date().toISOString(),
      recurringRule: { frequency: 'daily', interval: 1 },
    });
    const { body: options } = await http.get('/mirror/plan/options').expect(200);
    const [habit] = (options as CyclePlanOptions).habits;
    expect(habit.name).toBe('Meditar');
    await save({ weeks: 4, mainId: tcc._id, mainGoal: 300, habitId: habit.id });
    expect((await plan())!.habit).toEqual({ id: habit.id, name: 'Meditar', done: 0 });
    await http.patch(`/tasks/${meditate._id}/conclude`).expect(200);
    expect((await plan())!.habit).toEqual({ id: habit.id, name: 'Meditar', done: 1 });
  });

  it('o Plano do dia sobe a tarefa do plano até a meta da semana, e a pessoa pode desligar', async () => {
    const tcc = await project();
    const reading = await task({ name: 'Escrever capítulo', project: tcc._id });
    const date = new Date().toISOString().slice(0, 10);
    const top = async () =>
      (await http.get(`/day-plan?date=${date}&userId=${USER}`).expect(200)).body.top as Array<{
        task: { name: string };
        reasons: string[];
      }>;
    expect(await top()).toEqual([]);
    await save({ weeks: 4, mainId: tcc._id, mainGoal: 60 });
    expect(await top()).toMatchObject([{ task: { name: 'Escrever capítulo' } }]);
    expect((await top())[0].reasons).toContain('Do seu plano');
    await http
      .patch(`/settings/${USER}`)
      .send({ mutedSuggestions: ['cycle-plan'] })
      .expect(200);
    expect(await top()).toEqual([]);
    await http.patch(`/settings/${USER}`).send({ mutedSuggestions: [] }).expect(200);
    expect(await top()).toHaveLength(1);
    await work(reading._id, 60);
    expect(await top()).toEqual([]);
  });

  it('periodização (item 22): semanas pesadas/médias/leves, Blocos Maker e dia de recuperação no Plano do dia', async () => {
    const tcc = await project({ workType: 'writing' });
    const heavyTask = await task({
      name: 'Escrever revisão bibliográfica',
      project: tcc._id,
      difficult: 4,
      pomodorosPlanned: 4,
      deadline: new Date(Date.now() + 2 * DAY).toISOString(),
    });
    // validações de periodização
    await save({ weeks: 4, mainId: tcc._id, mainGoal: 300, weekKinds: ['heavy', 'light'] }, 400);
    await save({ weeks: 4, mainId: tcc._id, mainGoal: 300, recoveryWeekdays: [0, 1, 2, 3] }, 400);

    // semana 1 pesada (+20% na meta = 360 min; Bloco Maker sugerido = 120 min)
    await save({
      weeks: 4,
      mainId: tcc._id,
      mainGoal: 300,
      weekKinds: ['heavy', 'medium', 'heavy', 'light'],
      recoveryWeekdays: [],
    });
    // registra 1 Bloco Maker no projeto do plano
    const startedAt = new Date(Date.now() - 5000);
    await conn.collection('pomodoro_sessions').insertOne({
      userId: USER,
      taskId: heavyTask._id,
      kind: 'maker',
      plannedSeconds: 7200,
      actualSeconds: 3600,
      completed: true,
      startedAt,
      endedAt: startedAt,
    });
    const heavyView = (await plan())!;
    expect(heavyView).toMatchObject({
      currentIntensity: 'heavy',
      makerMinutes: 120,
      makerBlocks: 1,
      recoveryToday: false,
      main: { goal: 300, weekGoal: 360 },
    });

    // marca hoje como dia de recuperação deliberada: capacidade cai para 50%, maker sugere 60 min e pesada sai do top
    const today = new Date().toISOString().slice(0, 10);
    const { body: toggled } = await http
      .post('/mirror/plan/recovery-day')
      .send({ active: true, day: today })
      .expect(201);
    expect(toggled.plan).toMatchObject({ recoveryToday: true, makerMinutes: 60 });

    const { body: dayPlan } = await http
      .get(`/day-plan?date=${today}&capacityMinutes=240&tzOffsetMinutes=0&userId=${USER}`)
      .expect(200);
    expect(dayPlan.capacityMinutes).toBe(120);
    expect(dayPlan.cycleDay).toMatchObject({
      intensity: 'heavy',
      recoveryDay: true,
      capacityFactor: 0.5,
      makerMinutes: 60,
      workType: 'writing',
    });
    expect(dayPlan.lightDay).toMatchObject({
      reason: 'recovery',
      heldBack: 1,
      heldIds: [heavyTask._id],
    });

    // desmarcar devolve a capacidade normal
    await http.post('/mirror/plan/recovery-day').send({ active: false, day: today }).expect(201);
    const { body: normalPlan } = await http
      .get(`/day-plan?date=${today}&capacityMinutes=240&tzOffsetMinutes=0&userId=${USER}`)
      .expect(200);
    expect(normalPlan.capacityMinutes).toBe(240);
    expect(normalPlan.cycleDay).toMatchObject({ recoveryDay: false, makerMinutes: 120 });
  });
});
