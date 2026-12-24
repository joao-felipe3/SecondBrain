/** Integração da Fase 15B: ajustar a semana que não cabe (item 24, ADR-032). */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { addDays, localDayKey } from '@src/gamification/rules/game-days.util';
import type { CyclePlanView } from '@src/mirror/services/cycle-plan.service';
import type { WeekFitView } from '@src/projects/services/planning/week-fit.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Ajustar a semana (Fase 15B)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('weekfit');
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
      'week_adjustments',
    ]) {
      await conn.collection(name).deleteMany({});
    }
  });

  // o mesmo fuso que o servidor usa para quem nunca abriu o app
  const TZ = 0;
  const TODAY = localDayKey(new Date(), TZ);
  /** 2 h livres por dia, de manhã cedo: o dia inteiro ainda pela frente. */
  const query = { date: TODAY, tzOffsetMinutes: TZ, capacityMinutes: 120, nowMinute: 0 };

  const task = async (name: string, inDays: number, pomodoros: number, body: object = {}) => {
    const { body: saved } = await http
      .post('/tasks')
      .send({
        name,
        priority: 2,
        pomodorosPlanned: pomodoros,
        deadline: `${addDays(TODAY, inDays)}T15:00:00.000Z`,
        ...body,
      })
      .expect(201);
    return saved as { _id: string };
  };
  const week = async () =>
    (await http.get('/day-plan/week').query(query).expect(200)).body as WeekFitView;
  const decide = (choice: string, key: string, to: string | number, status = 201) =>
    http
      .post('/day-plan/week')
      .send({ ...query, choice, key, to: String(to) })
      .expect(status);
  const stored = async (name: string) => (await conn.collection('tasks').findOne({ name }))!;

  it('aceitar leva a tarefa sem contar adiamento, e desfazer devolve o prazo exato', async () => {
    await task('Relatório', 0, 4, { priority: 4 });
    const { _id } = await task('Leitura', 0, 4);
    const before = (await stored('Leitura')).deadline as Date;
    const { tight, proposals } = await week();
    expect(tight).toBe(true);
    expect(proposals).toHaveLength(1);
    const [{ key, to }] = proposals;
    expect({ key, to }).toEqual({ key: `move:${_id}`, to: addDays(TODAY, 1) });

    // o que a pessoa leu precisa ser o que vai acontecer
    await decide('accept', key, addDays(TODAY, 3), 409);
    const { body: accepted } = await decide('accept', key, to);
    expect(accepted).toMatchObject({ tight: false, proposals: [], undo: key });
    const moved = await stored('Leitura');
    expect(localDayKey(moved.deadline as Date, TZ)).toBe(to);
    expect(moved.postponeCount ?? 0).toBe(0);

    const { body: undone } = await decide('undo', key, to);
    expect((await stored('Leitura')).deadline).toEqual(before);
    // desfeito vale como ignorado
    expect((undone as WeekFitView).proposals.map((p) => p.key)).not.toContain(key);
    await decide('undo', key, to, 409);
  });

  it('não desfaz por cima de uma mudança feita depois', async () => {
    await task('Relatório', 0, 4, { priority: 4 });
    const { _id } = await task('Leitura', 0, 4);
    const [{ key, to }] = (await week()).proposals;
    await decide('accept', key, to);
    const chosen = `${addDays(TODAY, 5)}T15:00:00.000Z`;
    await http.patch(`/tasks/${_id}`).send({ deadline: chosen }).expect(200);
    await decide('undo', key, to, 409);
    const after = await stored('Leitura');
    expect((after.deadline as Date).toISOString()).toBe(chosen);
    // mudar por conta própria continua contando
    expect(after.postponeCount).toBe(1);
  });

  it('ignorar vale por uma semana, e desligar a sugestão cala tudo', async () => {
    await task('Relatório', 0, 4, { priority: 4 });
    await task('Leitura', 0, 4);
    const [{ key, to }] = (await week()).proposals;
    const { body } = await decide('ignore', key, to);
    expect((body as WeekFitView).proposals.map((p) => p.key)).not.toContain(key);
    const { ignored } = (await conn.collection('week_adjustments').findOne({ userId: USER }))!;
    expect(ignored).toEqual([{ key, until: addDays(TODAY, 6) }]);

    await conn.collection('week_adjustments').deleteMany({});
    await conn
      .collection('settings')
      .updateOne({ userId: USER }, { $set: { mutedSuggestions: ['week-adjust'] } }, { upsert: true });
    expect(await week()).toMatchObject({ tight: false, proposals: [] });
  });

  it('baixa a meta do plano só nesta semana, e desfazer volta à normal', async () => {
    const { body: project } = await http
      .post('/projects')
      .send({
        name: 'TCC',
        description: 'x',
        color: '#8b4513',
        startDate: '2026-01-01',
        deadline: '2028-01-01',
        plannedHours: 10,
        shortTermGoal: 'x',
        midTermGoal: 'x',
        longTermGoal: 'x',
        status: 'in-progress',
      })
      .expect(201);
    await http.post('/mirror/plan').send({ weeks: 6, mainId: project._id, mainGoal: 600 }).expect(201);
    // 14 h livres na semana, 10 h do plano e 7 h de tarefas
    await task('Reforma', 6, 14);
    const { proposals } = await week();
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({ kind: 'goal', name: 'TCC', from: 600, to: 420, missing: 600 });

    const plan = async () => (await http.get('/mirror/plan').expect(200)).body.plan as CyclePlanView;
    const { key, to } = proposals[0];
    const { body: accepted } = await decide('accept', key, to);
    expect(accepted).toMatchObject({ tight: false, undo: key });
    expect((await plan()).main).toMatchObject({ goal: 600, weekGoal: 420, eased: true });
    await decide('undo', key, to);
    expect((await plan()).main).toMatchObject({ goal: 600, weekGoal: 600, eased: false });

    // na semana seguinte a meta normal volta sozinha
    await conn
      .collection('cycle_plans')
      .updateOne(
        { userId: USER },
        { $set: { from: addDays(TODAY, -7), eased: { from: addDays(TODAY, -7), main: 60 } } },
      );
    expect((await plan()).main).toMatchObject({ weekGoal: 600, eased: false });
  });

  it('recusa pedido fora do formato', async () => {
    await http.get('/day-plan/week').query({ date: TODAY }).expect(400);
    await decide('accept', 'move:x', TODAY, 400);
    await decide('apagar', `move:${'a'.repeat(24)}`, TODAY, 400);
  });
});
