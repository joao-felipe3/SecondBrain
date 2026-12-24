/** Integração da Fase 15B, item 18, e da Fase 16, item 19: ajuda para começar, e o que ela aprende. */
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
    for (const name of ['tasks', 'start_helps', 'debriefs', 'settings'])
      await conn.collection(name).deleteMany({});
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
    expect(await list()).toMatchObject([{ taskId: TASK, status: 'offer' }]);
    expect((await choose('preview')).body).toEqual({ status: 'asking', way: 'preview' });
    // trocar de ideia antes de responder não deixa duas escolhas
    await choose('tiny-step');
    expect(await conn.collection('start_helps').countDocuments()).toBe(1);
    expect(await list()).toEqual([{ taskId: TASK, status: 'asking', way: 'tiny-step' }]);
    const again = (await choose('not-helped')).body;
    expect(again).toMatchObject({ status: 'offer' });
    // o que acabou de não ajudar vai para o fim, já com o placar
    expect(again.ways.at(-1)).toEqual({ way: 'tiny-step', helped: 0, total: 1 });
    expect(again.pick.way).not.toBe('tiny-step');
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
    expect(await list()).toMatchObject([{ taskId: TASK, status: 'offer' }]);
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

  describe('o que ajuda quando você trava (Fase 16, item 19)', () => {
    const answered = (way: string, helped: boolean, count: number, extra: object = {}) =>
      conn.collection('start_helps').insertMany(
        Array.from({ length: count }, (_, i) => ({
          userId: 'default-user',
          taskId: `antiga-${way}-${helped}-${i}`,
          way,
          helped,
          postponeCount: 2,
          chosenAt: new Date(Date.now() - 86_400_000),
          ...extra,
        })),
      );
    const score = async () => (await http.get('/mirror/start-help/score').expect(200)).body;
    const settings = (change: object) => http.patch('/settings/default-user').send(change).expect(200);

    it('guarda a situação, o que foi destacado e a versão da regra; o destaque não muda a cada leitura', async () => {
      const [offer] = await list();
      expect(offer.ways.map(({ total }: { total: number }) => total)).toEqual([0, 0, 0]);
      expect(offer.pick).toMatchObject({ way: offer.ways[0].way, reason: 'trying' });
      expect(await list()).toEqual([offer]);
      await choose('woop');
      expect(await conn.collection('start_helps').findOne({})).toMatchObject({
        way: 'woop',
        situation: 'vague',
        suggested: offer.pick.way,
        version: 1,
        forgotten: false,
      });
    });

    it('mostra o placar, diz qual ajuda mais quando dá, e zerar recomeça sem apagar o Espelho', async () => {
      expect(await score()).toMatchObject({ status: 'learning', answers: 0, missing: 8, leader: null });
      await answered('preview', true, 9);
      await answered('preview', false, 1);
      await answered('tiny-step', false, 5);
      // de outra pessoa e de mais de 180 dias atrás não contam
      await answered('woop', true, 5, { userId: 'outra' });
      await answered('woop', true, 5, { chosenAt: new Date(Date.now() - 200 * 86_400_000) });
      expect(await score()).toEqual({
        status: 'leading',
        answers: 15,
        missing: 0,
        leader: 'preview',
        ways: [
          { way: 'tiny-step', helped: 0, total: 5 },
          { way: 'preview', helped: 9, total: 10 },
          { way: 'woop', helped: 0, total: 0 },
        ],
      });
      await choose('preview');
      const { body } = await http.delete('/mirror/start-help/score').expect(200);
      expect(body).toMatchObject({ status: 'learning', answers: 0, leader: null });
      expect(await helped()).toEqual([{ way: 'preview', count: 9 }]);
      // a escolha que esperava resposta conta depois de respondida
      await choose('helped');
      expect(await score()).toMatchObject({ answers: 1 });
    });

    it('desligado, volta à ordem fixa sem placar; o WOOP desligado sai da lista', async () => {
      await answered('preview', true, 9);
      await answered('tiny-step', false, 6);
      await settings({ mutedSuggestions: ['start-help-learning'] });
      const none = { helped: 0, total: 0 };
      expect(await list()).toEqual([
        {
          taskId: TASK,
          status: 'offer',
          pick: null,
          ways: [
            { way: 'tiny-step', ...none },
            { way: 'preview', ...none },
            { way: 'woop', ...none },
          ],
        },
      ]);
      expect(await score()).toMatchObject({ status: 'off', answers: 15 });
      await settings({ mutedSuggestions: [], enabledModules: { woop: false } });
      const [offer] = await list();
      expect(offer.ways).toHaveLength(2);
      expect((await score()).ways).toHaveLength(2);
    });
  });
});
