/**
 * Fase 17B, itens 11 e 20: as prioridades da semana e a lista única "Um dia". Sobe o `AppModule` contra um MongoDB em
 * memória.
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { DEFAULT_USER_ID as U } from '@src/shared/user/default-user';

jest.setTimeout(120_000);

const TODAY = '2026-12-24';

describe('Revisão da semana: prioridades e "Um dia"', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('weekly-review-lists');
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
    for (const name of ['week_priorities', 'brain_dump_items', 'tasks']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const newTask = async (name: string) =>
    (await http.post('/tasks').send({ name, pomodorosPlanned: 1, deadline: null }).expect(201)).body
      ._id as string;

  describe('prioridades da semana', () => {
    const choose = (items: object[]) => http.put('/week-priorities').send({ today: TODAY, items });

    it('antes da primeira escolha não há nada', async () => {
      const { body } = await http.get('/week-priorities').expect(200);
      expect(body).toEqual({ chosenOn: null, items: [] });
    });

    it('a tarefa diz o nome e se está feita; o texto livre é marcado à mão', async () => {
      const task = await newTask('Entregar o relatório');
      const { body } = await choose([
        { name: 'nome velho', taskId: task },
        { name: '  Dormir cedo ' },
      ]).expect(200);
      expect(body).toEqual({
        chosenOn: TODAY,
        items: [
          { id: expect.any(String), name: 'Entregar o relatório', taskId: task, done: false },
          { id: expect.any(String), name: 'Dormir cedo', taskId: null, done: false },
        ],
      });

      await conn
        .collection('tasks')
        .updateOne({ _id: new Types.ObjectId(task) }, { $set: { isConcluded: true, status: 'done' } });
      const marked = await http
        .put(`/week-priorities/${body.items[1].id}/done`)
        .send({ done: true })
        .expect(200);
      expect(marked.body.items.map((item: { done: boolean }) => item.done)).toEqual([true, true]);
      expect((await http.get('/week-priorities').expect(200)).body).toEqual(marked.body);
    });

    it('a escolha nova toma o lugar da anterior, e a tarefa apagada deixa o nome', async () => {
      const task = await newTask('Some');
      await choose([{ name: 'Some', taskId: task }]).expect(200);
      await conn.collection('tasks').deleteMany({});
      expect((await http.get('/week-priorities').expect(200)).body.items).toEqual([
        expect.objectContaining({ name: 'Some', taskId: null, done: false }),
      ]);
      expect((await choose([]).expect(200)).body).toEqual({ chosenOn: TODAY, items: [] });
      expect(await conn.collection('week_priorities').countDocuments()).toBe(1);
    });

    it('recusa quatro, texto vazio e uma prioridade de outra pessoa', async () => {
      await choose(['a', 'b', 'c', 'd'].map((name) => ({ name }))).expect(400);
      await choose([{ name: '' }]).expect(400);
      const theirs = new Types.ObjectId();
      await conn.collection('week_priorities').insertOne({
        userId: 'outra-pessoa',
        chosenOn: TODAY,
        items: [{ _id: theirs, name: 'X', taskId: null, done: false }],
      });
      await http
        .put(`/week-priorities/${String(theirs)}/done`)
        .send({ done: true })
        .expect(404);
      expect((await http.get('/week-priorities').expect(200)).body.items).toEqual([]);
    });
  });

  describe('"Um dia"', () => {
    const someday = async () => (await http.get('/someday').expect(200)).body.items;

    it('junta pensamentos e tarefas, do mais novo para o mais antigo', async () => {
      const thought = (
        await http.post(`/cognitive/${U}/brain-dump`).send({ text: 'Aprender violão' }).expect(201)
      ).body._id as string;
      await http.post(`/cognitive/${U}/brain-dump`).send({ text: 'Ainda na entrada' }).expect(201);
      await http
        .post(`/cognitive/${U}/brain-dump/${thought}/convert`)
        .send({ target: 'parking-lot' })
        .expect(201);
      for (const [name, shelf, shelvedDay] of [
        ['Guardada', 'parked', '2026-01-10'],
        ['Arquivada', 'archived', '2026-01-12'],
        ['Esperando', 'waiting', null],
      ]) {
        const id = await newTask(name as string);
        await conn
          .collection('tasks')
          .updateOne({ _id: new Types.ObjectId(id) }, { $set: { shelf, shelvedDay } });
      }
      expect(await someday()).toEqual([
        expect.objectContaining({ id: thought, kind: 'thought', name: 'Aprender violão' }),
        expect.objectContaining({ kind: 'task', name: 'Arquivada', since: '2026-01-12' }),
        expect.objectContaining({ kind: 'task', name: 'Guardada', since: '2026-01-10' }),
      ]);
    });

    it('o pensamento volta para a entrada, uma vez só', async () => {
      const { insertedId } = await conn.collection('brain_dump_items').insertOne({
        userId: U,
        text: 'Aprender violão',
        source: 'manual',
        status: 'archived',
        convertedToType: 'parking-lot',
        convertedAt: new Date(),
      });
      await http.post(`/someday/thoughts/${String(insertedId)}/return`).expect(200);
      expect(await someday()).toEqual([]);
      const inbox = (await http.get(`/cognitive/${U}/brain-dump?status=inbox`).expect(200)).body;
      expect(inbox.items).toEqual([
        expect.objectContaining({ text: 'Aprender violão', convertedToType: null }),
      ]);
      await http.post(`/someday/thoughts/${String(insertedId)}/return`).expect(404);
      await http.post('/someday/thoughts/nada/return').expect(404);
    });
  });
});
