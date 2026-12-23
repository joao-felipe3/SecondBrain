/** Integração da Fase 15B, item 18: ajuda para começar uma tarefa adiada. */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const TASK = '6b2b29415cd53e45b2c6e52d';

describe('Ajuda para começar (Fase 15B, item 18)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('start-help');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of ['tasks', 'start_helps', 'debriefs']) await conn.collection(name).deleteMany({});
    await conn.collection('tasks').insertOne({
      _id: new Types.ObjectId(TASK),
      userId: 'default-user',
      name: 'Escrever o relatório',
      status: 'todo',
      isConcluded: false,
      deadline: new Date(),
      postponeCount: 2,
    });
  });

  const list = async () => (await http.get('/mirror/start-help').expect(200)).body;
  const choose = (choice: unknown, status = 201) =>
    http.post(`/mirror/start-help/${TASK}`).send({ choice }).expect(status);
  const helped = async () => (await http.get('/mirror/patterns').expect(200)).body.helped;

  it('guarda o jeito escolhido, pergunta se ajudou e conta só o que ajudou', async () => {
    expect(await list()).toEqual([{ taskId: TASK, status: 'offer' }]);
    expect((await choose('preview')).body).toEqual({ status: 'asking', way: 'preview' });
    // trocar de ideia antes de responder não deixa duas escolhas
    await choose('tiny-step');
    expect(await conn.collection('start_helps').countDocuments()).toBe(1);
    expect(await list()).toEqual([{ taskId: TASK, status: 'asking', way: 'tiny-step' }]);
    expect((await choose('not-helped')).body).toEqual({ status: 'offer' });
    expect(await helped()).toEqual([]);
    await choose('woop');
    expect((await choose('helped')).body).toEqual({ status: 'hidden' });
    expect(await helped()).toEqual([{ way: 'woop', count: 1 }]);
  });

  it('dispensada, só volta se a tarefa for adiada de novo; a tarefa não muda', async () => {
    const before = await conn.collection('tasks').findOne({});
    expect((await choose('not-now')).body).toEqual({ status: 'hidden' });
    expect(await conn.collection('tasks').findOne({})).toEqual(before);
    expect(await list()).toEqual([]);
    await choose('preview', 409);
    await conn.collection('tasks').updateOne({}, { $set: { postponeCount: 3 } });
    expect(await list()).toEqual([{ taskId: TASK, status: 'offer' }]);
  });

  it('não lista a tarefa pouco adiada, a concluída nem a guardada', async () => {
    for (const change of [{ postponeCount: 1 }, { isConcluded: true }, { shelf: 'parked' }]) {
      await conn
        .collection('tasks')
        .updateOne({}, { $set: { postponeCount: 2, isConcluded: false, shelf: null, ...change } });
      expect(await list()).toEqual([]);
    }
  });

  it('recusa resposta sem escolha, valor estranho e tarefa que não existe', async () => {
    await choose('helped', 409);
    await choose('split', 400);
    await choose({ $ne: null }, 400);
    await http
      .post('/mirror/start-help/6b2b29415cd53e45b2c6e5ff')
      .send({ choice: 'preview' })
      .expect(404);
  });
});
