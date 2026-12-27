/**
 * Fase 17B, itens 8, 9 e 26: áreas da vida, o mês por área e os registros com vencimento. Sobe o `AppModule` contra um
 * MongoDB em memória.
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { DueNoticesService } from '@src/due-items/due-notices.service';
import { EvolutionMonthService } from '@src/evolution/services/evolution-month.service';
import { PushService } from '@src/notifications-push/push.service';
import { DEFAULT_USER_ID as U } from '@src/shared/user/default-user';

jest.setTimeout(120_000);

interface Area {
  id: string;
  name: string;
}

describe('Áreas da vida e vencimentos', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('areas-and-due-items');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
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
    jest.restoreAllMocks();
    for (const name of ['life_areas', 'due_items', 'tasks', 'projects', 'pomodoro_sessions']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const areas = async () => (await http.get('/life-areas').expect(200)).body as Area[];

  const project = async (name: string, areaId: string, extra: object = {}) =>
    (
      await http
        .post('/projects')
        .send({
          name,
          areaId,
          description: 'Teste',
          color: '#336699',
          status: 'pending',
          startDate: '2026-12-01',
          deadline: '2027-06-30',
          plannedHours: 10,
          shortTermGoal: 'a',
          midTermGoal: 'b',
          longTermGoal: 'c',
          ...extra,
        })
        .expect(201)
    ).body._id as string;

  describe('áreas', () => {
    it('começa com cinco, e pedir de novo não repete', async () => {
      const [first, second] = await Promise.all([areas(), areas()]);
      expect(first.map(({ name }) => name)).toEqual(['Saúde', 'Casa', 'Carreira', 'Estudos', 'Pessoas']);
      expect(second).toEqual(first);
    });

    it('cria, renomeia e recusa nome repetido ou vazio', async () => {
      const [health] = await areas();
      await http.post('/life-areas').send({ name: ' saude ' }).expect(400);
      await http.post('/life-areas').send({ name: '   ' }).expect(400);
      const { body } = await http.post('/life-areas').send({ name: ' Fé ' }).expect(201);
      expect((body as Area[]).at(-1)?.name).toBe('Fé');
      await http.put(`/life-areas/${health.id}`).send({ name: 'Corpo' }).expect(200);
      expect((await areas())[0]).toEqual({ id: health.id, name: 'Corpo' });
      await http
        .put(`/life-areas/${String(new Types.ObjectId())}`)
        .send({ name: 'X' })
        .expect(404);
    });

    it('o projeto com descrição e objetivos em branco também guarda a área', async () => {
      const [health, home] = await areas();
      const blank = { description: '', shortTermGoal: '', midTermGoal: '', longTermGoal: '' };
      const id = await project('Correr', health.id, blank);
      const { body } = await http
        .patch(`/projects/${id}`)
        .send({ ...blank, areaId: home.id })
        .expect(200);
      expect(body).toMatchObject({ ...blank, areaId: home.id });
    });

    it('são no máximo doze', async () => {
      await areas();
      for (let n = 6; n <= 12; n++) {
        await http
          .post('/life-areas')
          .send({ name: `Área ${n}` })
          .expect(201);
      }
      await http.post('/life-areas').send({ name: 'Mais uma' }).expect(400);
    });

    it('apagar todas não traz as cinco de volta', async () => {
      for (const { id } of await areas()) await http.delete(`/life-areas/${id}`).expect(200);
      expect(await areas()).toEqual([]);
    });

    it('apagar uma tira a área dos projetos e dos hábitos, que continuam', async () => {
      const [health, home] = await areas();
      const run = await project('Correr 10 km', health.id);
      const roof = await project('Telhado', home.id);
      const { body: habit } = await http
        .post('/tasks')
        .send({ name: 'Alongar', pomodorosPlanned: 1, deadline: null, areaId: health.id })
        .expect(201);
      expect(habit.areaId).toBe(health.id);

      await http.delete(`/life-areas/${health.id}`).expect(200);

      expect((await http.get(`/projects/${run}`).expect(200)).body.areaId ?? null).toBeNull();
      expect((await http.get(`/projects/${roof}`).expect(200)).body.areaId).toBe(home.id);
      expect((await http.get(`/tasks/${habit._id}`).expect(200)).body.areaId ?? null).toBeNull();
    });

    it('a área de um projeto sai com null, e um id que não é id é recusado', async () => {
      const [health] = await areas();
      const path = `/projects/${await project('Correr', health.id)}`;
      await http.patch(path).send({ areaId: 'saude' }).expect(400);
      await http.patch(path).send({ areaId: null }).expect(200);
      expect((await http.get(path).expect(200)).body.areaId ?? null).toBeNull();
    });
  });

  describe('o mês por área', () => {
    const NOW = new Date('2026-12-23T15:00:00.000Z');
    const insert = async (collection: string, doc: object) =>
      String((await conn.collection(collection).insertOne(doc)).insertedId);
    let hour = 0;
    const work = (taskId: string | null, minutes: number, day = '2026-12-10') =>
      insert('pomodoro_sessions', {
        userId: U,
        taskId,
        kind: 'focus',
        plannedSeconds: minutes * 60,
        actualSeconds: minutes * 60,
        completed: true,
        // duas sessões com o mesmo começo contam como uma
        startedAt: new Date(`${day}T${10 + (hour++ % 10)}:00:00.000Z`),
        endedAt: new Date(`${day}T22:00:00.000Z`),
      });
    const month = () => app.get(EvolutionMonthService).view(U, '2026-12', NOW);

    it('a área do hábito vale mais que a do projeto, e uma apagada conta como sem área', async () => {
      const [health, home, career] = await areas();
      const house = await insert('projects', { name: 'Casa nova', areaId: home.id });
      const task = (extra: object) =>
        insert('tasks', { name: 'T', project: new Types.ObjectId(house), ...extra });
      await work(await task({}), 60);
      await work(await task({ areaId: health.id, microTaskType: 'habit' }), 90);
      await work(await task({ areaId: String(new Types.ObjectId()) }), 20);
      await work(await task({}), 30, '2026-11-10');
      await work(null, 10);
      // sem registro antes de novembro, não haveria com que comparar
      await work(null, 5, '2026-10-05');

      const { areas: rows } = await month();
      expect(rows.map(({ name, minutes, minutesBefore }) => [name, minutes, minutesBefore])).toEqual([
        ['Saúde', 90, 0],
        ['Casa', 60, 30],
        [null, 30, 0],
      ]);
      expect(rows.some(({ id }) => id === career.id)).toBe(false);
    });

    it('a área escolhida na série vale para as vezes que já passaram', async () => {
      const [health] = await areas();
      const template = await insert('tasks', { name: 'Treino', areaId: health.id });
      const past = { name: 'Treino', parentRecurringId: new Types.ObjectId(template) };
      await work(await insert('tasks', past), 45);
      expect((await month()).areas).toMatchObject([{ name: 'Saúde', minutes: 45 }]);
    });

    it('sem nada em área nenhuma, a lista vem vazia', async () => {
      await work(null, 25);
      expect((await month()).areas).toEqual([]);
    });
  });

  describe('vencimentos', () => {
    const passport = { name: 'Passaporte', kind: 'document', dueOn: '2027-03-10', noticeDays: 30 };
    const rent = { name: 'Aluguel', kind: 'bill', dueOn: '2027-01-31', noticeDays: 3, everyMonths: 1 };
    const add = async (body: object) =>
      (await http.post('/due-items').send(body).expect(201)).body as { id: string };

    it('lista pelo vencimento; o que não volta mais vai para o fim', async () => {
      const { id } = await add({ ...passport, dueOn: '2027-01-02' });
      await add(passport);
      await add(rent);
      await http.post(`/due-items/${id}/done`).send({ today: '2026-12-25' }).expect(201);
      const { body } = await http.get('/due-items').expect(200);
      expect(
        (body as { name: string; dueOn: string; closed: boolean }[]).map((item) => [
          item.name,
          item.dueOn,
          item.closed,
        ]),
      ).toEqual([
        ['Aluguel', '2027-01-31', false],
        ['Passaporte', '2027-03-10', false],
        ['Passaporte', '2027-01-02', true],
      ]);
    });

    it('resolver leva ao próximo vencimento e guarda o dia 31', async () => {
      const { id } = await add(rent);
      const done = (today: string) => http.post(`/due-items/${id}/done`).send({ today }).expect(201);
      expect((await done('2027-01-30')).body).toMatchObject({
        dueOn: '2027-02-28',
        doneOn: '2027-01-30',
        closed: false,
      });
      // editar só o nome não perde o dia da série
      await http
        .put(`/due-items/${id}`)
        .send({ ...rent, name: 'Aluguel da casa', dueOn: '2027-02-28' })
        .expect(200);
      expect((await done('2027-02-28')).body.dueOn).toBe('2027-03-31');
    });

    it('desfazer volta ao vencimento de antes, uma vez só', async () => {
      const { id } = await add(rent);
      const undo = () => http.post(`/due-items/${id}/undo-done`).expect(201);
      await http.post(`/due-items/${id}/done`).send({ today: '2027-01-30' }).expect(201);
      expect((await undo()).body).toMatchObject({ dueOn: '2027-01-31', doneOn: null });
      expect((await undo()).body).toMatchObject({ dueOn: '2027-01-31', doneOn: null });
    });

    it('mudar a data reabre o que estava resolvido', async () => {
      const { id } = await add(passport);
      await http.post(`/due-items/${id}/done`).send({ today: '2027-03-01' }).expect(201);
      const { body } = await http
        .put(`/due-items/${id}`)
        .send({ ...passport, dueOn: '2037-03-10' })
        .expect(200);
      expect(body).toMatchObject({ closed: false, dueOn: '2037-03-10' });
    });

    it('recusa tipo desconhecido, dia torto e nome vazio; apagar duas vezes dá 404', async () => {
      await http
        .post('/due-items')
        .send({ ...passport, kind: 'money' })
        .expect(400);
      await http
        .post('/due-items')
        .send({ ...passport, dueOn: '10/03/2027' })
        .expect(400);
      await http
        .post('/due-items')
        .send({ ...passport, dueOn: '2027-02-31' })
        .expect(400);
      await http
        .post('/due-items')
        .send({ ...passport, name: ' ' })
        .expect(400);
      const { id } = await add(passport);
      await http.delete(`/due-items/${id}`).expect(200);
      await http.delete(`/due-items/${id}`).expect(404);
    });

    describe('avisos', () => {
      const sent = { sent: 1, deferred: false };
      const spy = (result: object = sent) =>
        jest.spyOn(app.get(PushService), 'sendPush').mockResolvedValue(result as never);
      const sweep = (at: string) => app.get(DueNoticesService).sweep(new Date(at));

      it('junta os do dia num aviso só, que não se repete', async () => {
        await add({ ...passport, dueOn: '2027-01-10', noticeDays: 7 });
        await add({ ...rent, dueOn: '2027-01-05' });
        const push = spy();
        expect(await sweep('2027-01-04T15:00:00.000Z')).toBe(1);
        expect(await sweep('2027-01-04T15:10:00.000Z')).toBe(0);
        expect(push).toHaveBeenCalledTimes(1);
        const payload = push.mock.calls[0][1];
        expect(payload).toMatchObject({
          title: '2 vencimentos',
          body: 'Aluguel vence amanhã · Passaporte vence em 6 dias',
        });
        // no modo privado, nenhum nome
        expect(payload.discreet?.body).not.toMatch(/Aluguel|Passaporte/);
      });

      it('sozinho no dia, o nome vai no título, e o modo privado o tira de lá também', async () => {
        await add({ ...rent, dueOn: '2027-01-05' });
        const push = spy();
        await sweep('2027-01-04T15:00:00.000Z');
        const { discreet, ...open } = push.mock.calls[0][1];
        expect(open.title).toBe('Aluguel vence amanhã');
        expect(JSON.stringify({ ...open, ...discreet })).not.toContain('Aluguel');
      });

      it('de madrugada espera, e sem o aparelho responder tenta de novo', async () => {
        await add({ ...rent, dueOn: '2027-01-05' });
        const push = spy({ sent: 0, deferred: false, reason: 'unreachable' });
        await sweep('2027-01-05T03:00:00.000Z');
        expect(push).not.toHaveBeenCalled();
        await sweep('2027-01-05T15:00:00.000Z');
        await sweep('2027-01-05T15:10:00.000Z');
        expect(push).toHaveBeenCalledTimes(2);
      });

      it('resolvido antes do dia não avisa mais', async () => {
        const { id } = await add({ ...passport, dueOn: '2027-01-05' });
        await http.post(`/due-items/${id}/done`).send({ today: '2027-01-03' }).expect(201);
        const push = spy();
        await sweep('2027-01-05T15:00:00.000Z');
        expect(push).not.toHaveBeenCalled();
      });
    });
  });
});
