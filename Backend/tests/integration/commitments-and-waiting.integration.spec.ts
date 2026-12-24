/**
 * Fase 17B, itens 3 e 24: compromisso com hora e tarefa "Aguardando". Sobe o `AppModule` contra um MongoDB em memória.
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { DayPlanService } from '@src/projects/services/planning/day-plan.service';
import { WeekFitService } from '@src/projects/services/planning/week-fit.service';
import { tasksOnBoard } from '@src/gamification/services/tasks-on-board';

jest.setTimeout(120_000);

const USER = 'default-user';
// quinta-feira
const DAY = '2027-01-14';
const NEXT = '2027-01-15';

describe('Compromissos e "Aguardando"', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('commitments');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const name of ['commitments', 'routine_blocks', 'day_layouts', 'tasks']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const dentist = { name: 'Dentista', date: DAY, startMinute: 14 * 60, durationMinutes: 60 };
  const mark = async (body: object = dentist) =>
    (await http.post('/commitments').send(body).expect(201)).body as { id: string };
  const budget = async (day = DAY) =>
    (await http.get(`/routine/${USER}/budget?date=${day}`).expect(200)).body;
  const plan = async (query = '') => (await http.get(`/day-plan?date=${DAY}${query}`).expect(200)).body;
  const sleep = () =>
    http
      .post(`/routine/${USER}`)
      .send({
        name: 'Sono',
        kind: 'sleep',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        startMinute: 23 * 60,
        durationMinutes: 480,
      })
      .expect(201);

  describe('/commitments', () => {
    it('marca, lista no período, muda e apaga', async () => {
      const { id } = await mark({ ...dentist, name: '  Dentista ' });
      const list = (from: string, to: string) => http.get(`/commitments?from=${from}&to=${to}`);
      expect((await list(DAY, NEXT).expect(200)).body).toEqual([{ id, ...dentist }]);
      expect((await list(NEXT, NEXT)).body).toEqual([]);
      expect((await list(DAY, `${NEXT}&userId=outra`)).body).toEqual([]);

      const moved = await http.patch(`/commitments/${id}`).send({ startMinute: 900 }).expect(200);
      expect(moved.body).toEqual({ id, ...dentist, startMinute: 900 });
      await http.delete(`/commitments/${id}`).expect(200);
      await http.delete(`/commitments/${id}`).expect(404);
    });

    it('recusa o que não faz sentido', async () => {
      for (const wrong of [
        { name: '   ' },
        { date: 'terça' },
        { date: '2027-02-30' },
        { date: { $ne: 'x' } },
        { startMinute: 1440 },
        { durationMinutes: 0 },
      ]) {
        await http
          .post('/commitments')
          .send({ ...dentist, ...wrong })
          .expect(400);
      }
      await http.patch('/commitments/xx').send({ name: 'a' }).expect(404);
      await http.get('/commitments?from=x&to=y').expect(400);
    });

    it('sai do tempo livre do dia e corta a janela em duas, só naquele dia', async () => {
      const free = (await budget()).freeMinutes;
      await mark();
      const day = await budget();
      expect(day).toMatchObject({ freeMinutes: free - 60, hasRoutine: false });
      expect(day.fixed).toEqual([
        expect.objectContaining({ name: 'Dentista', isCommitment: true, start: 840, end: 900 }),
      ]);
      expect(day.windows.map((w: { start: number; end: number }) => [w.start, w.end])).toEqual([
        [420, 840],
        [900, 1380],
      ]);
      expect((await budget(NEXT)).freeMinutes).toBe(free);
    });

    it('o que passa da meia-noite também ocupa o dia seguinte', async () => {
      await mark({ name: 'Plantão', date: DAY, startMinute: 20 * 60, durationMinutes: 13 * 60 });
      expect((await budget(NEXT)).fixed).toEqual([
        expect.objectContaining({ name: 'Plantão', start: 420, end: 540 }),
      ]);
    });

    it('diminui a capacidade do plano, com ou sem rotina, e a da semana', async () => {
      const week = async () => {
        const query = { date: DAY, nowMinute: 0, capacityMinutes: 240 };
        const { context } = await app.get(DayPlanService, { strict: false }).load(query);
        const { capacity } = await app
          .get(WeekFitService, { strict: false })
          ['freeTime'](USER, query, context);
        return capacity.slice(0, 2);
      };
      expect(await week()).toEqual([240, 240]);
      expect((await plan('&capacityMinutes=240')).capacityMinutes).toBe(240);
      await mark();
      expect((await plan('&capacityMinutes=240')).capacityMinutes).toBe(180);
      expect((await plan('&capacityMinutes=30')).capacityMinutes).toBe(0);
      expect(await week()).toEqual([180, 240]);

      await sleep();
      const withRoutine = (await plan()).capacityMinutes;
      await conn.collection('commitments').deleteMany({});
      // a folga de 20% também encolhe
      expect((await plan()).capacityMinutes - withRoutine).toBe(48);
    });

    it('a missão já encaixada continua no mesmo horário quando a janela se parte', async () => {
      const layout = async () => (await http.get(`/day-layout?date=${DAY}`)).body.placements;
      const block = { kind: 'meal', daysOfWeek: [4], startMinute: 720, durationMinutes: 60 };
      await http
        .post(`/routine/${USER}`)
        .send({ name: 'Almoço', ...block })
        .expect(201);
      const placements = [
        { taskId: 'manha', window: 0 },
        { taskId: 'tarde', window: 1 },
      ];
      await http.post('/day-layout').send({ day: DAY, placements }).expect(200);
      // 9h às 10h: a manhã vira duas janelas iguais, e a tarde passa de segunda para terceira
      const { id } = await mark({ ...dentist, startMinute: 540 });
      expect(await layout()).toEqual([
        { taskId: 'manha', window: 0 },
        { taskId: 'tarde', window: 2 },
      ]);
      await http.delete(`/commitments/${id}`).expect(200);
      expect(await layout()).toEqual(placements);
    });
  });

  describe('/task-waiting', () => {
    const create = async (body: object = {}) =>
      (
        await http
          .post('/tasks')
          .send({ name: 'Assinar o contrato', pomodorosPlanned: 1, ...body })
          .expect(201)
      ).body as { id: string };
    const yesterday = '2027-01-13T15:00:00.000Z';
    const wait = (id: string, body: object = {}) =>
      http.put(`/task-waiting/${id}`).send({ for: 'o cartório', today: DAY, ...body });
    const planned = async () => JSON.stringify(await plan()).includes('Assinar o contrato');
    const onBoard = async () => {
      const tasks = await app.get(TaskRepository, { strict: false }).find({});
      return tasksOnBoard(tasks, { find: async () => [] });
    };

    it('sai do plano e do que tira HP, e guarda desde quando ao mudar o dia de cobrar', async () => {
      const { id } = await create({ deadline: yesterday });
      expect(await planned()).toBe(true);
      expect(await onBoard()).toHaveLength(1);

      const waiting = await wait(id, { for: ' o cartório ', followUpOn: NEXT }).expect(200);
      expect(waiting.body).toMatchObject({
        shelf: 'waiting',
        waiting: { for: 'o cartório', since: DAY, followUpOn: NEXT },
      });
      expect(await planned()).toBe(false);
      expect(await onBoard()).toHaveLength(0);

      const again = await wait(id, { for: 'a Ana', today: NEXT }).expect(200);
      expect(again.body.waiting).toEqual({ for: 'a Ana', since: DAY });
    });

    it('quando chega, o prazo que passou na espera vira hoje, sem contar como adiamento', async () => {
      const { id } = await create({ deadline: yesterday });
      await wait(id).expect(200);
      const back = await http
        .post(`/task-waiting/${id}/end`)
        .send({ today: DAY, tzOffsetMinutes: 180 })
        .expect(200);
      expect(back.body).toMatchObject({ deadline: '2027-01-14T15:00:00.000Z', postponeCount: 0 });
      expect(back.body.shelf).toBeUndefined();
      expect(back.body.waiting).toBeUndefined();
      expect(await planned()).toBe(true);

      const later = await create({ deadline: '2027-02-01T15:00:00.000Z' });
      await wait(later.id).expect(200);
      const kept = await http.post(`/task-waiting/${later.id}/end`).send({ today: DAY });
      expect(kept.body.deadline).toBe('2027-02-01T15:00:00.000Z');
    });

    it('concluir tira a espera', async () => {
      const { id } = await create();
      await wait(id).expect(200);
      const done = await http.patch(`/tasks/${id}/conclude`).expect(200);
      expect(done.body).toMatchObject({ isConcluded: true });
      expect(done.body.shelf).toBeUndefined();
      await wait(id).expect(400);
    });

    it('recusa hábito, tarefa guardada, quem falta e dia que não existe', async () => {
      const { id } = await create();
      await wait(id, { for: ' ' }).expect(400);
      await wait(id, { followUpOn: '2027-02-30' }).expect(400);
      await wait('6b2d61c7d721d68cd7c39d38').expect(404);
      await conn.collection('tasks').updateMany({}, { $set: { shelf: 'parked' } });
      await wait(id).expect(400);
      await conn.collection('tasks').deleteMany({});
      await create({
        microTaskType: 'habit',
        recurringRule: { frequency: 'daily', interval: 1, daysOfWeek: [], exceptions: [] },
      });
      const habits = await conn.collection('tasks').find({}).toArray();
      expect(habits.length).toBeGreaterThan(0);
      for (const { _id } of habits) await wait(String(_id)).expect(400);
    });
  });
});
