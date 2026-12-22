/** Integração da Fase 13, Fatia 4: a tela da intenção é do cliente, e o backend registra a escolha. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Guardião do OS, Fatia 4 (Fase 13)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('guardian-s4');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue({ generateContent: jest.fn().mockResolvedValue('{}') })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({ monitoringEnabled: true, monitoringPaused: false })
      .expect(200);
  });

  const signal = () =>
    http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'os-guardian', dopamineCategory: 'social', durationSeconds: 60 })
      .expect(201);
  const rule = async (type: string, name = 'Se eu abrir rede social') => {
    const res = await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name,
        trigger: { type: 'dopamine-source' },
        action: { type, message: 'Ler 1 página' },
        cooldownMinutes: 5,
      })
      .expect(201);
    return (res.body as { _id: string })._id;
  };
  const choose = (body: Record<string, unknown>) =>
    http
      .post(`/monitoring/${USER}/guardian/interventions`)
      .send({ clientEventId: 'e1', occurredAt: new Date().toISOString(), ...body });
  const pending = async () =>
    (await http.get(`/monitoring/${USER}/interventions`).expect(200)).body as unknown[];
  const logs = () => conn.collection('intervention_logs').find({}).toArray();

  it('o sinal não repete no app o que o cliente já mostra', async () => {
    await rule('show-intention');
    await rule('soft-block');
    await signal();
    expect(await logs()).toHaveLength(0);
  });

  it('cada escolha tem o seu estado e nenhuma volta como aviso no app', async () => {
    const ruleId = await rule('show-intention');
    const expected = {
      back: 'accepted',
      snooze: 'snoozed',
      pass: 'bypassed',
      dismiss: 'dismissed',
    };
    for (const choice of Object.keys(expected)) {
      await choose({ ruleId, choice, clientEventId: choice }).expect(201);
    }
    const stored = await logs();
    expect(Object.fromEntries(stored.map((l) => [l.clientEventId, l.status]))).toEqual(expected);
    expect(stored[0]).toMatchObject({
      origin: 'os-guardian',
      title: 'Se eu abrir rede social',
      message: 'Ler 1 página',
      actionType: 'show-intention',
    });
    expect(await pending()).toHaveLength(0);
  });

  it('um reenvio não vira outro registro nem troca a escolha', async () => {
    const ruleId = await rule('show-intention');
    await choose({ ruleId, choice: 'back' }).expect(201);
    await choose({ ruleId, choice: 'pass' }).expect(201);
    expect((await logs()).map((l) => l.status)).toEqual(['accepted']);
  });

  it('"5 minutos e volto" não impede os outros avisos da mesma fonte', async () => {
    await choose({ ruleId: await rule('show-intention'), choice: 'snooze' }).expect(201);
    await rule('gentle-nudge', 'Lembrete');
    await signal();
    expect(await pending()).toHaveLength(1);
  });

  it('recusa escolha desconhecida e regra que não existe', async () => {
    const ruleId = await rule('show-intention');
    await choose({ ruleId, choice: 'hard' }).expect(400);
    await choose({ ruleId: 'x', choice: 'back' }).expect(400);
    await choose({ ruleId: '6b29c9130fbf85351b472edc', choice: 'back' }).expect(404);
  });
});
